import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import vm from "node:vm";
import {
  hasInstallPrompt,
  INSTALL_PROMPT_SCRIPT,
  isAppInstalled,
  showInstallPrompt,
  subscribeToInstallState,
} from "./installPrompt";

class FakeWindow extends EventTarget {
  isStandalone = false;
  onbeforeinstallprompt = null;
  matchMedia = () => ({ matches: this.isStandalone });
}

const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
const originalStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
let fakeWindow: FakeWindow;
let stored: Map<string, string>;

function installPromptEvent() {
  let promptCount = 0;
  const event = new Event("beforeinstallprompt", { cancelable: true });
  return Object.assign(event, {
    getPromptCount: () => promptCount,
    prompt: () => {
      promptCount += 1;
      return Promise.resolve();
    },
    userChoice: Promise.resolve({ outcome: "accepted" as const }),
  });
}

function runScript(): void {
  vm.runInNewContext(INSTALL_PROMPT_SCRIPT, {
    Event,
    localStorage: globalThis.localStorage,
    window: fakeWindow,
  });
}

function restore(name: string, descriptor: PropertyDescriptor | undefined): void {
  if (descriptor) {
    Object.defineProperty(globalThis, name, descriptor);
  } else {
    Reflect.deleteProperty(globalThis, name);
  }
}

beforeEach(() => {
  fakeWindow = new FakeWindow();
  stored = new Map<string, string>();
  Object.defineProperty(globalThis, "window", { configurable: true, value: fakeWindow });
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string): string | null => stored.get(key) ?? null,
      removeItem: (key: string) => stored.delete(key),
      setItem: (key: string, value: string) => {
        stored.set(key, value);
      },
    },
  });
});

afterEach(() => {
  restore("window", originalWindow);
  restore("localStorage", originalStorage);
});

describe("install prompt", () => {
  it("keeps a prompt that fires before anything subscribes, and uses it once", async () => {
    runScript();
    const event = installPromptEvent();
    fakeWindow.dispatchEvent(event);

    assert.equal(event.defaultPrevented, true);
    assert.equal(hasInstallPrompt(), true);
    assert.equal(await showInstallPrompt(), true);
    assert.equal(event.getPromptCount(), 1);
    assert.equal(hasInstallPrompt(), false);
    assert.equal(await showInstallPrompt(), false);
  });

  it("tells subscribers when the prompt arrives and after the install", () => {
    runScript();
    let changes = 0;
    const unsubscribe = subscribeToInstallState(() => {
      changes += 1;
    });

    fakeWindow.dispatchEvent(installPromptEvent());
    assert.equal(isAppInstalled(), false);
    fakeWindow.dispatchEvent(new Event("appinstalled"));
    assert.equal(isAppInstalled(), true);
    assert.equal(changes, 2);

    unsubscribe();
    fakeWindow.dispatchEvent(installPromptEvent());
    assert.equal(changes, 2);
  });

  it("forgets the install when the browser offers it again", () => {
    stored.set("bondery_pwa_installed", "true");
    runScript();
    assert.equal(isAppInstalled(), true);

    fakeWindow.dispatchEvent(installPromptEvent());
    assert.equal(isAppInstalled(), false);
  });

  it("counts the installed app itself as installed", () => {
    fakeWindow.isStandalone = true;
    runScript();
    assert.equal(isAppInstalled(), true);
  });
});
