import assert from "node:assert/strict";
import { getEventListeners } from "node:events";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it, mock } from "node:test";
import {
  fetchWithDeadline,
  isRequestTimeoutError,
  withDeadline,
} from "#http/fetch-with-deadline.js";

/** Long enough that a test only reaches it when the code waits for something it must not. */
const NEVER_MS = 60_000;

/** A real server, because the order of headers, body and abort is what is under test. */
let server: Server;
let baseUrl: string;

before(async () => {
  server = createServer((request, response) => {
    if (request.url === "/silent") {
      return;
    }
    response.writeHead(200, { "Content-Type": "application/json" });
    response.write('{"ok":');
    if (request.url === "/slow-body") {
      setTimeout(() => response.end("true}"), 150);
      return;
    }
    if (request.url !== "/stuck-body") {
      response.end("true}");
    }
  });
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(() => {
  server.closeAllConnections();
  server.close();
});

describe("fetchWithDeadline", () => {
  it("returns a response that arrives in time", async () => {
    const response = await fetchWithDeadline(`${baseUrl}/ok`, undefined, { timeoutMs: NEVER_MS });
    assert.deepEqual(await response.json(), { ok: true });
  });

  it("times out when the server never answers", async () => {
    await assert.rejects(
      fetchWithDeadline(`${baseUrl}/silent`, undefined, { timeoutMs: 30 }),
      isRequestTimeoutError,
    );
  });

  it("times out when the body stops halfway", async () => {
    const response = await fetchWithDeadline(`${baseUrl}/stuck-body`, undefined, {
      timeoutMs: 100,
    });
    await assert.rejects(response.text(), isRequestTimeoutError);
  });

  it("reports a timeout also where the runtime rejects the body with an AbortError", async () => {
    const abortError = new DOMException("BodyStreamBuffer was aborted", "AbortError");
    const fake = mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
      const response = new Response("");
      response.text = () =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener("abort", () => reject(abortError));
        });
      return response;
    });
    // The fake holds no socket, so something else has to keep the process alive.
    const keepAlive = setTimeout(() => undefined, NEVER_MS);
    try {
      const response = await fetchWithDeadline("https://x.test", undefined, { timeoutMs: 20 });
      await assert.rejects(response.text(), isRequestTimeoutError);
    } finally {
      clearTimeout(keepAlive);
      fake.mock.restore();
    }
  });

  it("lets a stream run past the deadline when it covers the headers only", async () => {
    const response = await fetchWithDeadline(`${baseUrl}/slow-body`, undefined, {
      covers: "headers",
      timeoutMs: 100,
    });
    assert.equal(await response.text(), '{"ok":true}');
  });

  it("still stops a stream when the caller aborts", async () => {
    const caller = new AbortController();
    const response = await fetchWithDeadline(
      `${baseUrl}/stuck-body`,
      { signal: caller.signal },
      { covers: "headers", timeoutMs: NEVER_MS },
    );
    const body = response.text();
    caller.abort();
    await assert.rejects(body, { name: "AbortError" });
  });

  it("keeps a caller abort an AbortError", async () => {
    const caller = new AbortController();
    const pending = fetchWithDeadline(
      `${baseUrl}/silent`,
      { signal: caller.signal },
      { timeoutMs: NEVER_MS },
    );
    caller.abort();
    await assert.rejects(pending, { name: "AbortError" });
  });

  it("does not start when the caller has already aborted", async () => {
    await assert.rejects(
      fetchWithDeadline(`${baseUrl}/ok`, { signal: AbortSignal.abort() }, { timeoutMs: NEVER_MS }),
      { name: "AbortError" },
    );
  });

  it("leaves no listener on a signal that many calls share", async () => {
    const shared = new AbortController();
    for (let call = 0; call < 3; call += 1) {
      const response = await fetchWithDeadline(
        `${baseUrl}/ok`,
        { signal: shared.signal },
        { timeoutMs: NEVER_MS },
      );
      await response.text();
    }
    assert.equal(getEventListeners(shared.signal, "abort").length, 0);
  });
});

describe("withDeadline", () => {
  it("reports a timeout when the work rejects because it was aborted", async () => {
    await assert.rejects(
      withDeadline(
        (signal) =>
          new Promise((_resolve, reject) => {
            signal.addEventListener("abort", () => {
              reject(new DOMException("cancelled", "AbortError"));
            });
          }),
        { timeoutMs: 20 },
      ),
      isRequestTimeoutError,
    );
  });

  it("passes on the work's own error", async () => {
    await assert.rejects(
      withDeadline(() => Promise.reject(new Error("broken file")), { timeoutMs: NEVER_MS }),
      { message: "broken file" },
    );
  });
});
