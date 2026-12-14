import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { setImmediate as nextTick } from "node:timers/promises";
import { ColorSchemeScript } from "@mantine/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createThemeCookieManager } from "@/lib/theme/theme-cookie-manager";
import {
  DEFAULT_THEME_PREFERENCE,
  isThemePreference,
  parseThemePreference,
  serverColorScheme,
  THEME_COOKIE_NAME,
  THEME_COOKIE_OPTIONS,
  THEME_PREFERENCES,
} from "@/lib/theme/theme-preference";

const NONCE_ATTRIBUTE_RE = /nonce="n0nce"/u;
const MS_PER_DAY = 86_400_000;
const DAYS_PER_YEAR = 365;

describe("theme cookie contract", () => {
  it("names the cookie bondery-theme and allows exactly light, dark and auto", () => {
    assert.equal(THEME_COOKIE_NAME, "bondery-theme");
    assert.deepEqual([...THEME_PREFERENCES], ["light", "dark", "auto"]);
    assert.equal(DEFAULT_THEME_PREFERENCE, "auto");
  });

  it("is host-only, site-wide, Lax and lasts one year", () => {
    assert.equal(
      "domain" in THEME_COOKIE_OPTIONS,
      false,
      "a Domain attribute would share the cookie",
    );
    assert.equal(THEME_COOKIE_OPTIONS.path, "/");
    assert.equal(THEME_COOKIE_OPTIONS.sameSite, "lax");
    assert.equal(THEME_COOKIE_OPTIONS.lifetimeMs, DAYS_PER_YEAR * MS_PER_DAY);
  });
});

describe("parseThemePreference", () => {
  it("accepts each allowed value", () => {
    for (const value of THEME_PREFERENCES) {
      assert.equal(parseThemePreference(value), value);
      assert.equal(isThemePreference(value), true);
    }
  });

  it("falls back to auto for a missing value", () => {
    assert.equal(parseThemePreference(undefined), "auto");
    assert.equal(parseThemePreference(null), "auto");
    assert.equal(parseThemePreference(""), "auto");
  });

  it("falls back to auto for an unknown or differently written value", () => {
    for (const value of ["system", "Dark", "DARK", " dark", "dark ", "dark,light", "0", "true"]) {
      assert.equal(parseThemePreference(value), "auto", JSON.stringify(value));
    }
  });

  it("falls back to auto for a value that looks like an injection", () => {
    for (const value of [
      "dark; Path=/; Domain=.usebondery.com",
      "dark\r\nSet-Cookie: session=1",
      '"><script>alert(1)</script>',
      "dark\u0000",
      "__proto__",
      "constructor",
    ]) {
      assert.equal(parseThemePreference(value), "auto", JSON.stringify(value));
    }
  });
});

describe("serverColorScheme", () => {
  it("sets the attribute for an explicit choice and leaves it unset for auto", () => {
    assert.equal(serverColorScheme("light"), "light");
    assert.equal(serverColorScheme("dark"), "dark");
    assert.equal(serverColorScheme("auto"), undefined);
  });
});

describe("color scheme script for the cookie preference", () => {
  const html = (preference: "light" | "dark" | "auto") =>
    renderToStaticMarkup(
      createElement(ColorSchemeScript, {
        defaultColorScheme: preference,
        localStorageKey: THEME_COOKIE_NAME,
        nonce: "n0nce",
      }),
    );

  it("falls back to the cookie preference and never reads the old localStorage key", () => {
    for (const preference of THEME_PREFERENCES) {
      const script = html(preference);
      assert.match(script, new RegExp(`: "${preference}";`, "u"));
      assert.equal(script.includes("mantine-color-scheme-value"), false);
      assert.match(script, NONCE_ATTRIBUTE_RE);
    }
  });
});

type ChangeListener = (event: { changed: { name: string; value: string }[] }) => void;

/** Just enough of `CookieStore` for the manager: records writes, and fires `change`. */
function fakeCookieStore(options: { rejectWrites?: boolean } = {}) {
  const listeners = new Set<ChangeListener>();
  const sets: Record<string, unknown>[] = [];
  const deletes: Record<string, unknown>[] = [];
  return {
    addEventListener: (_type: string, listener: ChangeListener) => listeners.add(listener),
    delete: (init: Record<string, unknown>) => {
      deletes.push(init);
      return Promise.resolve();
    },
    deletes,
    fire: (name: string, value: string) => {
      for (const listener of listeners) {
        listener({ changed: [{ name, value }] });
      }
    },
    listenerCount: () => listeners.size,
    removeEventListener: (_type: string, listener: ChangeListener) => listeners.delete(listener),
    set: (init: Record<string, unknown>) => {
      sets.push(init);
      return options.rejectWrites ? Promise.reject(new Error("blocked")) : Promise.resolve();
    },
    sets,
  };
}

function installWindow(properties: Record<string, unknown>) {
  Object.defineProperty(globalThis, "window", { configurable: true, value: properties });
}

let warn: ReturnType<typeof mock.method>;

/** A fresh fake window and a silenced console for each test of a describe block. */
function useFakeBrowser() {
  beforeEach(() => {
    warn = mock.method(console, "warn", () => undefined);
  });

  afterEach(() => {
    Reflect.deleteProperty(globalThis, "window");
    mock.restoreAll();
  });
}

describe("theme cookie manager", () => {
  useFakeBrowser();

  it("returns the default on the server, where there is no window", () => {
    const manager = createThemeCookieManager();
    assert.equal(manager.get("dark"), "dark");
    manager.set("light");
    assert.equal(manager.get("dark"), "dark");
  });

  it("returns the default until a value is set, then the new value", () => {
    installWindow({ cookieStore: fakeCookieStore() });
    const manager = createThemeCookieManager();

    assert.equal(manager.get("auto"), "auto");
    manager.set("dark");
    assert.equal(manager.get("auto"), "dark");
  });

  it("writes a host-only Lax cookie that expires in a year", () => {
    const store = fakeCookieStore();
    installWindow({ cookieStore: store });
    const before = Date.now();

    createThemeCookieManager().set("dark");

    assert.equal(store.sets.length, 1);
    const [written] = store.sets;
    assert.equal(written?.["name"], "bondery-theme");
    assert.equal(written?.["value"], "dark");
    assert.equal(written?.["path"], "/");
    assert.equal(written?.["sameSite"], "lax");
    assert.equal("domain" in (written ?? {}), false);
    const expires = Number(written?.["expires"]);
    assert.ok(expires >= before + DAYS_PER_YEAR * MS_PER_DAY, "expires in less than a year");
    assert.ok(expires <= Date.now() + DAYS_PER_YEAR * MS_PER_DAY, "expires in more than a year");
  });

  it("writes once for a repeated value and ignores a value that is not allowed", () => {
    const store = fakeCookieStore();
    installWindow({ cookieStore: store });
    const manager = createThemeCookieManager();

    manager.set("dark");
    manager.set("dark");
    manager.set("system" as never);

    assert.equal(store.sets.length, 1);
  });

  it("clear deletes the cookie and goes back to the default", () => {
    const store = fakeCookieStore();
    installWindow({ cookieStore: store });
    const manager = createThemeCookieManager();
    manager.set("dark");

    manager.clear();

    assert.deepEqual(store.deletes, [{ name: "bondery-theme", path: "/" }]);
    assert.equal(manager.get("auto"), "auto");
  });
});

describe("theme cookie manager across tabs and failures", () => {
  useFakeBrowser();

  it("applies a change from another tab, and ignores this tab's own write", () => {
    const store = fakeCookieStore();
    installWindow({ cookieStore: store });
    const manager = createThemeCookieManager();
    const updates: string[] = [];
    manager.subscribe((value) => {
      updates.push(value);
    });

    manager.set("dark");
    store.fire("bondery-theme", "dark");
    store.fire("bondery-theme", "light");
    store.fire("bondery-theme", "system");
    store.fire("other-cookie", "dark");

    assert.deepEqual(updates, ["light"]);
    assert.equal(manager.get("auto"), "light");
  });

  it("stops listening after unsubscribe", () => {
    const store = fakeCookieStore();
    installWindow({ cookieStore: store });
    const manager = createThemeCookieManager();
    const updates: string[] = [];

    manager.subscribe((value) => {
      updates.push(value);
    });
    assert.equal(store.listenerCount(), 1);
    manager.unsubscribe();
    store.fire("bondery-theme", "dark");

    assert.equal(store.listenerCount(), 0);
    assert.deepEqual(updates, []);
  });

  it("keeps the choice for the page session when the browser has no Cookie Store API", () => {
    installWindow({});
    const manager = createThemeCookieManager();

    manager.set("dark");
    manager.subscribe(() => undefined);
    manager.unsubscribe();
    manager.clear();

    assert.equal(manager.get("auto"), "auto");
  });

  it("reports a refused write instead of swallowing it", async () => {
    installWindow({ cookieStore: fakeCookieStore({ rejectWrites: true }) });

    createThemeCookieManager().set("dark");
    await nextTick();

    assert.equal(warn.mock.callCount(), 1);
  });
});
