/**
 * The built bundle calls `connector_reply` in the shape the Bridge accepts.
 * The Rust test of the command reads the same fixture.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { createContext, runInContext } from "node:vm";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const BUNDLE_PATH = join(HERE, "../../../dist/linkedin.iife.js");
const FIXTURE_PATH = join(HERE, "__fixtures__/connector-reply.invoke.json");

const INVALID_ENVELOPE = {
  op: "refresh",
  requestId: "req-bad",
  runId: "33333333-3333-4333-8333-333333333333",
  v: 1,
};

describe("linkedin bundle invoke", () => {
  it("sends the reply as a string through a frozen Tauri API", async () => {
    const calls: unknown[] = [];
    const invoke = (command: string, args: unknown) => {
      calls.push({ args, command });
      return Promise.resolve();
    };
    // Tauri freezes `__TAURI__.core`, so nothing can rewrite the call after the bundle makes it.
    const window = {
      __TAURI__: Object.freeze({ core: Object.freeze({ invoke }) }),
    };
    const context = createContext({ location: { origin: "https://www.linkedin.com" }, window });
    runInContext(readFileSync(BUNDLE_PATH, "utf8"), context);
    await runInContext(
      `window.__BONDERY_BRIDGE__.dispatch(${JSON.stringify(INVALID_ENVELOPE)})`,
      context,
    );

    // The round trip moves the recorded arguments out of the vm realm.
    assert.deepEqual(JSON.parse(JSON.stringify(calls)), [
      JSON.parse(readFileSync(FIXTURE_PATH, "utf8")),
    ]);
  });
});
