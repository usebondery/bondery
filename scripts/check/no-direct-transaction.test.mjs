/** Regression tests for biome/plugins/no-direct-transaction.grit. */
import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { lintWithPlugin, readRepoFile } from "./biome-plugin-harness.mjs";

const PLUGIN = "no-direct-transaction.grit";
const MESSAGE_RE = /direct \$transaction call/u;
const WRAPPER_CALL_RE = /runInTransaction\(\s*prisma,/u;
const WRAPPER_FILE = "apps/api/src/lib/sync/run-in-transaction.ts";
const REAL_FILE = "apps/api/src/lib/carddav/snapshot.ts";
const MUTATED_FILE = "apps/api/src/lib/carddav/snapshot-mutated.ts";

const body = (statement) => `export const f = async (ctx: any) => { ${statement} };`;

/** Each case: [name, path, statement, expected diagnostic count]. */
const CASES = [
  [
    "the list form",
    "apps/api/src/services/a.ts",
    "await prisma.$transaction([prisma.tag.deleteMany({})]);",
    1,
  ],
  [
    "a callback",
    "apps/api/src/domains/b.ts",
    "await db.$transaction(async (tx) => { await tx.tag.create({}); });",
    1,
  ],
  [
    "a callback with options",
    "apps/api/src/lib/c.ts",
    "return prisma.$transaction(async (tx) => tx.tag.count(), { timeout: 1 });",
    1,
  ],
  [
    "a type argument",
    "apps/api/src/lib/d.ts",
    "return prisma.$transaction<number>(async (tx) => tx.tag.count());",
    1,
  ],
  [
    "another client expression",
    "apps/api/src/lib/e.ts",
    "await domainDb(ctx).$transaction(async (tx) => { await tx.tag.create({}); });",
    1,
  ],
  [
    "runInTransaction",
    "apps/api/src/services/f.ts",
    "await runInTransaction(prisma, async (tx) => { await tx.tag.create({}); });",
    0,
  ],
  [
    "a test file",
    "apps/api/src/services/g.test.ts",
    "await prisma.$transaction(async (tx) => { await tx.tag.create({}); });",
    0,
  ],
  [
    "a test harness",
    "apps/api/src/test/h.ts",
    "await prisma.$transaction(async (tx) => { await tx.tag.create({}); });",
    0,
  ],
  [
    "another package",
    "packages/db/src/i.ts",
    "await prisma.$transaction(async (tx) => { await tx.tag.create({}); });",
    0,
  ],
];

let counts;

/** A function, so test bodies capture no `let`. */
const countOf = (path) => counts.get(path) ?? 0;

before(() => {
  const real = readRepoFile(REAL_FILE);
  const mutated = real.replace(WRAPPER_CALL_RE, "prisma.$$transaction(");
  assert.notEqual(mutated, real, `${REAL_FILE} no longer calls runInTransaction this way`);

  counts = lintWithPlugin(PLUGIN, MESSAGE_RE, [
    ...CASES.map(([, path, statement]) => [path, body(statement)]),
    [WRAPPER_FILE, readRepoFile(WRAPPER_FILE)],
    [REAL_FILE, real],
    [MUTATED_FILE, mutated],
  ]);
});

describe("no-direct-transaction Biome plugin", () => {
  for (const [name, path, , expected] of CASES) {
    it(`reports ${expected} for ${name}`, () => {
      assert.equal(countOf(path), expected);
    });
  }

  it("passes the wrapper and a real caller, and fails that caller with a direct call", () => {
    assert.equal(countOf(WRAPPER_FILE), 0);
    assert.equal(countOf(REAL_FILE), 0);
    assert.equal(countOf(MUTATED_FILE), 1);
  });
});
