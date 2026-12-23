import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createFakeWindow,
  OTHER_URL,
  silentLog,
  TARGET_URL,
} from "#instagram/profile/__fixtures__/fakeWindow.js";
import { FULL_RESPONSE } from "#instagram/profile/__fixtures__/profileQuery.js";
import { installInstagramNetworkInterceptor } from "#instagram/profile/interceptor.js";
import type { NetworkMetaPayload } from "#instagram/profile/networkMeta.js";

describe("installInstagramNetworkInterceptor", () => {
  it("calls onMeta once with the meta of a matching fetch response, and returns the response", async () => {
    const { calls, win } = createFakeWindow(FULL_RESPONSE);
    const received: NetworkMetaPayload[] = [];
    installInstagramNetworkInterceptor(
      win,
      (meta) => {
        received.push(meta);
      },
      silentLog,
    );

    const response = await win.fetch(TARGET_URL);

    assert.equal(received.length, 1);
    assert.equal(received[0]?.username, "mira.example");
    assert.deepEqual(calls, [TARGET_URL]);
    assert.equal((await response.json()).data.user.username, "mira.example");
  });

  it("does not call onMeta for a request that is not the profile query", async () => {
    const { win } = createFakeWindow(FULL_RESPONSE);
    const received: NetworkMetaPayload[] = [];
    installInstagramNetworkInterceptor(
      win,
      (meta) => {
        received.push(meta);
      },
      silentLog,
    );

    await win.fetch(OTHER_URL);

    assert.equal(received.length, 0);
  });

  it("does not call onMeta when a matching response holds no profile", async () => {
    const { win } = createFakeWindow({ data: {} });
    const received: NetworkMetaPayload[] = [];
    installInstagramNetworkInterceptor(
      win,
      (meta) => {
        received.push(meta);
      },
      silentLog,
    );

    await win.fetch(TARGET_URL);

    assert.equal(received.length, 0);
  });
});

describe("installInstagramNetworkInterceptor: installing", () => {
  it("patches a window once, however often it is installed", async () => {
    const { win } = createFakeWindow(FULL_RESPONSE);
    const received: NetworkMetaPayload[] = [];
    installInstagramNetworkInterceptor(
      win,
      (meta) => {
        received.push(meta);
      },
      silentLog,
    );
    const patchedFetch = win.fetch;
    const patchedXhr = win.XMLHttpRequest;
    installInstagramNetworkInterceptor(
      win,
      (meta) => {
        received.push(meta);
      },
      silentLog,
    );

    assert.equal(win.fetch, patchedFetch);
    assert.equal(win.XMLHttpRequest, patchedXhr);
    await win.fetch(TARGET_URL);
    assert.equal(received.length, 1);
  });

  it("patches two different windows independently", () => {
    const first = createFakeWindow({});
    const second = createFakeWindow({});
    const originalSecondFetch = second.win.fetch;
    installInstagramNetworkInterceptor(first.win, () => undefined, silentLog);
    assert.equal(second.win.fetch, originalSecondFetch);
    installInstagramNetworkInterceptor(second.win, () => undefined, silentLog);
    assert.notEqual(second.win.fetch, originalSecondFetch);
  });

  it("keeps the fetch result when onMeta throws", async () => {
    const { win } = createFakeWindow(FULL_RESPONSE);
    installInstagramNetworkInterceptor(
      win,
      () => {
        throw new Error("sink failed");
      },
      silentLog,
    );

    const response = await win.fetch(TARGET_URL);

    assert.equal(response.status, 200);
  });
});
