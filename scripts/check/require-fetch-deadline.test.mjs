/**
 * Regression tests for biome/plugins/require-fetch-deadline.grit.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { lintWithPlugin, readRepoFile } from "./biome-plugin-harness.mjs";

const MESSAGE_RE = /Give this request a deadline/u;
const MAPY_CLIENT = "apps/api/src/lib/integrations/mapy-client.ts";
const MAPY_SIGNAL_RE = /^\s*signal: .*\n/mu;

/** Each case: [relative path, source, expected diagnostic count]. */
const CASES = [
  ["apps/webapp/src/url-only.ts", "export const f = (u: string) => fetch(u);", 1],
  [
    "apps/webapp/src/no-signal.ts",
    'export const f = (u: string) => fetch(u, { method: "POST" });',
    1,
  ],
  [
    "apps/mobile/src/globals.ts",
    "export const f = (u: string) => [globalThis.fetch(u), window.fetch(u, {})];",
    2,
  ],
  ["packages/helpers/src/x.ts", "export const f = (u: string) => fetch(u);", 1],
  [
    "apps/api/src/signal.ts",
    "export const f = (u: string) => fetch(u, { signal: AbortSignal.timeout(1) });",
    0,
  ],
  [
    "apps/api/src/shorthand.ts",
    "export const f = (u: string, signal: AbortSignal) => fetch(u, { method: 'GET', signal });",
    0,
  ],
  [
    "apps/webapp/src/request.ts",
    "export const f = (u: string, signal: AbortSignal) => fetch(new Request(u, { signal }), {});",
    0,
  ],
  [
    "apps/webapp/src/wrapper.ts",
    "export const f = (run: (u: string, o: object) => void) => run('/x', { timeoutMs: 1 });",
    0,
  ],
  [
    "apps/webapp/src/method.ts",
    "export const f = (handler: { fetch: (r: Request) => void }, r: Request) => handler.fetch(r);",
    0,
  ],
  ["apps/webapp/src/x.test.ts", "export const f = (u: string) => fetch(u);", 0],
  ["apps/api/src/test/helper.ts", "export const f = (u: string) => fetch(u);", 0],
  ["scripts/x.mjs", "export const f = (u) => fetch(u);", 0],
];

describe("require-fetch-deadline Biome plugin", () => {
  const source = readRepoFile(MAPY_CLIENT);
  const withoutSignal = source.replace(MAPY_SIGNAL_RE, "");
  const counts = lintWithPlugin("require-fetch-deadline.grit", MESSAGE_RE, [
    ...CASES,
    [MAPY_CLIENT, withoutSignal],
  ]);

  for (const [path, , expected] of CASES) {
    it(`reports ${expected} in ${path}`, () => {
      assert.equal(counts.get(path) ?? 0, expected);
    });
  }

  it("reports the Mapy.com client when its signal is removed", () => {
    assert.notEqual(withoutSignal, source, "the Mapy.com client no longer passes a signal");
    assert.equal(counts.get(MAPY_CLIENT), 1);
  });
});
