/** Regression tests for biome/plugins/no-root-client-in-transaction.grit. */
import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { lintWithPlugin, readRepoFile } from "./biome-plugin-harness.mjs";

const PLUGIN = "no-root-client-in-transaction.grit";
const MESSAGE_RE = /root client/u;
const REAL_FILE = "apps/api/src/domains/tags/create-tag.ts";
const MUTATED_FILE = "apps/api/src/domains/tags/create-tag-mutated.ts";

const body = (statements) => `export const f = async (ctx: any) => { ${statements} };`;

/** Each case: [name, statements, expected diagnostic count]. */
const CASES = [
  [
    "prisma in withSyncedWrite",
    "await withSyncedWrite(ctx, async (sw) => { await prisma.tag.findMany(); });",
    1,
  ],
  [
    "db in withSyncedWriteResult",
    "await withSyncedWriteResult(ctx, async (sw) => db.tag.count(), {});",
    1,
  ],
  [
    "domainDb in runInTransaction",
    "await runInTransaction(prisma, async (tx) => { await domainDb(ctx).tag.count(); });",
    1,
  ],
  [
    "db in runInTransaction",
    "await runInTransaction(db, async (tx) => { await db.tag.count(); });",
    1,
  ],
  [
    "raw SQL on the root client",
    "await prisma.$transaction(async (tx) => { await prisma.$executeRaw`SELECT 1`; });",
    1,
  ],
  [
    "a query nested in Promise.all",
    "await prisma.$transaction(async function (tx) { await Promise.all([tx.tag.count(), prisma.tag.count()]); }, {});",
    1,
  ],
  [
    "calls with type arguments",
    "await withSyncedWrite<void>(ctx, async (sw) => { await prisma.tag.count(); }); await runInTransaction<number, string>(prisma, async (tx) => db.tag.count()); await client.$transaction<void>(async (tx) => { await prisma.tag.count(); });",
    3,
  ],
  [
    "the transaction clients",
    "await withSyncedWrite(ctx, async (sw) => { await sw.db.tag.count(); }); await prisma.$transaction(async (tx) => tx.tag.count());",
    0,
  ],
  [
    "db taken from sw",
    "await withSyncedWrite(ctx, async (sw) => { const { db, userId } = sw; await db.tag.count(); });",
    0,
  ],
  [
    "a db parameter",
    "await withSyncedWrite(ctx, async ({ db }) => db.tag.count()); await runInTransaction(prisma, async (db) => db.tag.count());",
    0,
  ],
  ["the array form", "await prisma.$transaction([prisma.tag.count(), prisma.group.count()]);", 0],
  [
    "a query outside every callback",
    "await prisma.tag.count(); await db.$transaction(async (tx) => tx.tag.count());",
    0,
  ],
];

const casePath = (index) => `apps/api/src/cases/case-${index}.ts`;

let counts;

/** A function, so test bodies capture no `let`. */
const countOf = (path) => counts.get(path) ?? 0;

before(() => {
  const real = readRepoFile(REAL_FILE);
  const mutated = real.replaceAll("sw.db.", "prisma.");
  assert.notEqual(mutated, real, `${REAL_FILE} no longer queries through sw.db`);

  counts = lintWithPlugin(PLUGIN, MESSAGE_RE, [
    ...CASES.map(([, statements], index) => [casePath(index), body(statements)]),
    ["apps/api/src/cases/x.test.ts", body(CASES[0][1])],
    [REAL_FILE, real],
    [MUTATED_FILE, mutated],
  ]);
});

describe("no-root-client-in-transaction Biome plugin", () => {
  for (const [index, [name, , expected]] of CASES.entries()) {
    it(`reports ${expected} for ${name}`, () => {
      assert.equal(countOf(casePath(index)), expected);
    });
  }

  it("skips test files", () => {
    assert.equal(countOf("apps/api/src/cases/x.test.ts"), 0);
  });

  it("passes a real domain file and fails it with the root client", () => {
    assert.equal(countOf(REAL_FILE), 0);
    assert.ok(countOf(MUTATED_FILE) > 0);
  });
});
