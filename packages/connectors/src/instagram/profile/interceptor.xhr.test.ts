import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createFakeWindow,
  OTHER_URL,
  silentLog,
  TARGET_URL,
} from "#instagram/profile/__fixtures__/fakeWindow.js";
import { FULL_RESPONSE } from "#instagram/profile/__fixtures__/profileQuery.js";
import {
  type InterceptableWindow,
  installInstagramNetworkInterceptor,
} from "#instagram/profile/interceptor.js";
import type { NetworkMetaPayload } from "#instagram/profile/networkMeta.js";

/** A minimal `XMLHttpRequest`. `respond` ends the request: it fires `onload` and the load listeners. */
class FakeXhr {
  static readonly instances: FakeXhr[] = [];

  onload: (() => void) | null = null;
  readonly headers: Record<string, string> = {};
  readonly listeners: Array<() => void> = [];
  readonly openCalls: unknown[][] = [];
  readonly sendBodies: unknown[] = [];
  responseText = "";

  constructor() {
    FakeXhr.instances.push(this);
  }

  addEventListener(type: string, listener: () => void): void {
    if (type === "load") {
      this.listeners.push(listener);
    }
  }

  open(...args: unknown[]): void {
    this.openCalls.push(args);
  }

  respond(body: unknown): void {
    this.responseText = JSON.stringify(body);
    this.onload?.();
    for (const listener of this.listeners) {
      listener();
    }
  }

  send(body?: unknown): void {
    this.sendBodies.push(body);
  }

  setRequestHeader(name: string, value: string): void {
    this.headers[name.toLowerCase()] = value;
  }
}

/** Installs the interceptor on a window whose XHR is `FakeXhr`, and returns what `onMeta` got. */
function installOnFakeXhrWindow(): {
  received: NetworkMetaPayload[];
  win: InterceptableWindow;
} {
  FakeXhr.instances.length = 0;
  const { win } = createFakeWindow({});
  win.XMLHttpRequest = FakeXhr as unknown as typeof XMLHttpRequest;
  const received: NetworkMetaPayload[] = [];
  installInstagramNetworkInterceptor(
    win,
    (meta) => {
      received.push(meta);
    },
    silentLog,
  );
  return { received, win };
}

/** Runs one request through the patched XHR, as the page would, and ends it with `body`. */
function runXhr(win: InterceptableWindow, url: string, body: unknown): FakeXhr {
  const xhr = new win.XMLHttpRequest();
  xhr.open("POST", url);
  xhr.send("variables");
  const fake = FakeXhr.instances.at(-1);
  assert.ok(fake, "the patched XHR must build the original XHR");
  fake.respond(body);
  return fake;
}

describe("installInstagramNetworkInterceptor: XMLHttpRequest", () => {
  it("calls onMeta once for a matching XHR response", () => {
    const { received, win } = installOnFakeXhrWindow();

    runXhr(
      win,
      `${TARGET_URL}&doc_id=1&variables=${encodeURIComponent('{"username":"mira"}')}`,
      FULL_RESPONSE,
    );

    assert.equal(received.length, 1);
    assert.equal(received[0]?.username, "mira.example");
  });

  it("does not call onMeta for a request that is not the profile query", () => {
    const { received, win } = installOnFakeXhrWindow();

    runXhr(win, OTHER_URL, FULL_RESPONSE);

    assert.equal(received.length, 0);
  });

  it("passes open and send through to the original XHR unchanged", () => {
    const { win } = installOnFakeXhrWindow();

    const fake = runXhr(win, OTHER_URL, {});

    assert.deepEqual(fake.openCalls, [["POST", OTHER_URL, true, undefined, undefined]]);
    assert.deepEqual(fake.sendBodies, ["variables"]);
  });

  it("still runs the page's own onload handler", () => {
    const { win } = installOnFakeXhrWindow();
    let pageOnloadCalls = 0;

    const xhr = new win.XMLHttpRequest();
    xhr.onload = () => {
      pageOnloadCalls += 1;
    };
    xhr.open(
      "POST",
      `${TARGET_URL}&doc_id=1&variables=${encodeURIComponent('{"username":"mira"}')}`,
    );
    xhr.send();
    FakeXhr.instances.at(-1)?.respond(FULL_RESPONSE);

    assert.equal(pageOnloadCalls, 1);
  });

  it("keeps the page's request working when onMeta throws", () => {
    FakeXhr.instances.length = 0;
    const { win } = createFakeWindow({});
    win.XMLHttpRequest = FakeXhr as unknown as typeof XMLHttpRequest;
    installInstagramNetworkInterceptor(
      win,
      () => {
        throw new Error("sink failed");
      },
      silentLog,
    );
    let pageOnloadCalls = 0;

    const xhr = new win.XMLHttpRequest();
    xhr.onload = () => {
      pageOnloadCalls += 1;
    };
    xhr.open(
      "POST",
      `${TARGET_URL}&doc_id=1&variables=${encodeURIComponent('{"username":"mira"}')}`,
    );
    FakeXhr.instances.at(-1)?.respond(FULL_RESPONSE);

    assert.equal(pageOnloadCalls, 1);
  });
});
