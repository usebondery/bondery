/** Regression tests for biome/plugins/no-unsynced-sync-table-write.grit. */
import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { lintWithPlugin, readRepoFile } from "./biome-plugin-harness.mjs";

const PLUGIN = "no-unsynced-sync-table-write.grit";
const MESSAGE_RE = /mobile-synced table/u;
const REAL_FILE = "apps/api/src/domains/tags/create-tag.ts";
const MUTATED_FILE = "apps/api/src/domains/tags/create-tag-mutated.ts";

const WRITE = "await db.tag.create({ data });";

/** Each case: [name, path, source, expected diagnostic count]. */
const CASES = [
  [
    "a write with no wrapper",
    "apps/api/src/fail/bare.ts",
    `export async function f(db: any, data: any) { ${WRITE} }`,
    1,
  ],
  [
    "a write on a handle named sw.db with no wrapper",
    "apps/api/src/fail/sw-db.ts",
    "export async function f(sw: any, data: any) { await sw.db.tag.create({ data }); }",
    1,
  ],
  [
    "an import of the wrapper with no call",
    "apps/api/src/fail/import-only.ts",
    `import { withSyncedWrite } from "../lib/sync/synced-write.js";
export async function f(db: any, data: any) { ${WRITE} }`,
    1,
  ],
  [
    "the type imported and not used as a parameter",
    "apps/api/src/fail/type-import.ts",
    `import type { SyncedWrite } from "../lib/sync/synced-write.js";
export async function f(db: any, data: any) { ${WRITE} }`,
    1,
  ],
  [
    "a removed log writer name",
    "apps/api/src/fail/old-writer.ts",
    `declare const emitSyncBatch: any;
export async function f(db: any, data: any) { ${WRITE} await emitSyncBatch(); }`,
    1,
  ],
  [
    "a call of withSyncedWrite",
    "apps/api/src/pass/wrapped.ts",
    `export const f = (ctx: any, data: any) =>
  withSyncedWrite(ctx, async (sw) => { await sw.db.tag.create({ data }); }, { timeout: 1 });`,
    0,
  ],
  [
    "a call of withSyncedWriteResult",
    "apps/api/src/pass/wrapped-result.ts",
    `export const f = (ctx: any, data: any) =>
  withSyncedWriteResult(ctx, async (sw) => { await sw.db.tag.create({ data }); });`,
    0,
  ],
  [
    "a call with a type argument",
    "apps/api/src/pass/generic.ts",
    `export const f = (ctx: any, data: any) =>
  withSyncedWrite<void>(ctx, async (sw) => { await sw.db.tag.create({ data }); });`,
    0,
  ],
  [
    "a SyncedWrite parameter",
    "apps/api/src/pass/parameter.ts",
    "export async function f(sw: SyncedWrite, data: any) { await sw.db.tag.create({ data }); }",
    0,
  ],
  [
    "a test file",
    "apps/api/src/pass/x.test.ts",
    `export async function f(db: any, data: any) { ${WRITE} }`,
    0,
  ],
  [
    "code outside the API",
    "apps/webapp/src/pass.ts",
    `export async function f(db: any, data: any) { ${WRITE} }`,
    0,
  ],
];

let counts;

/** A function, so test bodies capture no `let`. */
const countOf = (path) => counts.get(path) ?? 0;

before(() => {
  const real = readRepoFile(REAL_FILE);
  const mutated = real.replaceAll("withSyncedWrite", "runInTransaction");
  assert.notEqual(mutated, real, `${REAL_FILE} no longer uses withSyncedWrite`);

  counts = lintWithPlugin(PLUGIN, MESSAGE_RE, [
    ...CASES.map(([, path, source]) => [path, source]),
    [REAL_FILE, real],
    [MUTATED_FILE, mutated],
  ]);
});

describe("no-unsynced-sync-table-write Biome plugin", () => {
  for (const [name, path, , expected] of CASES) {
    it(`reports ${expected} for ${name}`, () => {
      assert.equal(countOf(path), expected);
    });
  }

  it("passes a real domain file and fails it without withSyncedWrite", () => {
    assert.equal(countOf(REAL_FILE), 0);
    assert.ok(countOf(MUTATED_FILE) > 0);
  });
});
