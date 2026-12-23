import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseHTML } from "linkedom";
import { createLiveLinkedInHost, type LiveWindow } from "#linkedin/scrape/transport/live.js";

interface FakeResponse {
  json?: unknown;
  ok?: boolean;
  redirected?: boolean;
  status?: number;
  text?: string;
  url?: string;
}

interface FetchCall {
  init: RequestInit | undefined;
  url: string;
}

/** A stand-in for `window` with just the members the live host reads. */
function createFakeWindow(options: { cookie: string; responses: FakeResponse[] }) {
  const calls: FetchCall[] = [];
  const scrolls: [number, number][] = [];
  const queue = [...options.responses];
  const fakeWindow = {
    clearTimeout,
    DOMParser: parseHTML("<html></html>").window.DOMParser,
    document: { cookie: options.cookie },
    fetch: (url: string, init?: RequestInit) => {
      calls.push({ init, url });
      const next = queue.shift() ?? { ok: false, status: 404 };
      const status = next.status ?? 200;
      return Promise.resolve({
        json: () => Promise.resolve(next.json),
        ok: next.ok ?? (status >= 200 && status < 300),
        redirected: next.redirected ?? false,
        status,
        text: () => Promise.resolve(next.text ?? ""),
        url: next.url ?? url,
      });
    },
    location: { href: "https://www.linkedin.com/in/synthetic-handle/" },
    scrollTo: (x: number, y: number) => {
      scrolls.push([x, y]);
    },
    setTimeout,
  };
  return { calls, scrolls, win: fakeWindow as unknown as LiveWindow };
}

const JSESSIONID_ERROR_RE = /JSESSIONID/u;
const quietLog = { debug: () => undefined, error: () => undefined, warn: () => undefined };

describe("createLiveLinkedInHost", () => {
  it("reads the CSRF token from the JSESSIONID cookie", () => {
    const { win } = createFakeWindow({
      cookie: 'li_at=abc; JSESSIONID="ajax:123456"; lang=en',
      responses: [],
    });
    const host = createLiveLinkedInHost(win, { isDebug: () => false, log: quietLog });

    assert.equal(host.voyager.getCsrfToken(), "ajax:123456");
    assert.equal(host.voyager.getReferrer(), "https://www.linkedin.com/in/synthetic-handle/");
  });

  it("returns no CSRF token when signed out", () => {
    const { win } = createFakeWindow({ cookie: "lang=en", responses: [] });
    const host = createLiveLinkedInHost(win, { isDebug: () => false, log: quietLog });

    assert.equal(host.voyager.getCsrfToken(), null);
  });
});

describe("createLiveLinkedInHost requests", () => {
  it("sends the page session with each Voyager request and returns its status", async () => {
    const { calls, win } = createFakeWindow({
      cookie: "JSESSIONID=ajax:9",
      responses: [{ json: { included: [] }, status: 200 }],
    });
    const host = createLiveLinkedInHost(win, { isDebug: () => false, log: quietLog });

    const response = await host.voyager.getJson("/voyager/api/identity/dash/profiles?q=x");

    assert.deepEqual(response, { authRedirect: false, body: { included: [] }, status: 200 });
    assert.equal(calls[0]?.url, "https://www.linkedin.com/voyager/api/identity/dash/profiles?q=x");
    assert.equal(calls[0]?.init?.credentials, "include");
    assert.deepEqual(calls[0]?.init?.headers, {
      accept: "application/vnd.linkedin.normalized+json+2.1",
      "csrf-token": "ajax:9",
      "x-restli-protocol-version": "2.0.0",
    });
    assert.equal(calls[0]?.init?.referrer, "https://www.linkedin.com/in/synthetic-handle/");
  });

  it("returns a throttle status and no body", async () => {
    const { win } = createFakeWindow({
      cookie: "JSESSIONID=ajax:9",
      responses: [{ json: { ignored: true }, status: 429 }, { status: 999 }],
    });
    const host = createLiveLinkedInHost(win, { isDebug: () => false, log: quietLog });

    assert.deepEqual(await host.voyager.getJson("/voyager/api/a"), {
      authRedirect: false,
      body: null,
      status: 429,
    });
    assert.equal((await host.voyager.getJson("/voyager/api/b")).status, 999);
  });

  for (const redirectUrl of [
    "https://www.linkedin.com/checkpoint/challenge/abc",
    "https://www.linkedin.com/authwall?trk=x",
  ]) {
    it(`flags a redirect to ${redirectUrl}`, async () => {
      const { win } = createFakeWindow({
        cookie: "JSESSIONID=ajax:9",
        responses: [{ redirected: true, status: 200, url: redirectUrl }],
      });
      const host = createLiveLinkedInHost(win, { isDebug: () => false, log: quietLog });

      const response = await host.voyager.getJson("/voyager/api/a");

      assert.deepEqual(response, { authRedirect: true, body: null, status: 200 });
    });
  }
});

describe("createLiveLinkedInHost documents", () => {
  it("does not call Voyager when signed out", async () => {
    const { calls, win } = createFakeWindow({ cookie: "lang=en", responses: [] });
    const host = createLiveLinkedInHost(win, { isDebug: () => false, log: quietLog });

    await assert.rejects(host.voyager.getJson("/voyager/api/a"), JSESSIONID_ERROR_RE);
    assert.equal(calls.length, 0);
  });

  it("parses a fetched page and rejects a login wall", async () => {
    const { win } = createFakeWindow({
      cookie: "JSESSIONID=ajax:9",
      responses: [
        { text: "<html><body><main id='m'>hello</main></body></html>" },
        { redirected: true, text: "<html></html>", url: "https://www.linkedin.com/authwall" },
        { status: 500 },
      ],
    });
    const host = createLiveLinkedInHost(win, { isDebug: () => false, log: quietLog });

    const page = await host.doc.get("https://www.linkedin.com/in/synthetic-handle/details/x/");
    assert.equal(page?.querySelector("#m")?.textContent, "hello");
    assert.equal(await host.doc.get("https://www.linkedin.com/in/other/"), null);
    assert.equal(await host.doc.get("https://www.linkedin.com/in/broken/"), null);
  });

  it("reads the debug flag at each access and scrolls through the window", () => {
    let debug = false;
    const { scrolls, win } = createFakeWindow({ cookie: "", responses: [] });
    const host = createLiveLinkedInHost(win, { isDebug: () => debug, log: quietLog });

    assert.equal(host.debug, false);
    debug = true;
    assert.equal(host.debug, true);
    host.scrollTo?.(480);
    assert.deepEqual(scrolls, [[0, 480]]);
  });
});
