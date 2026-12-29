/** Regression tests for biome/plugins/no-route-db-write.grit. */
import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { lintWithPlugin, readRepoFile } from "./biome-plugin-harness.mjs";

const PLUGIN = "no-route-db-write.grit";
const MESSAGE_RE = /route module writes/u;
const REAL_FILE = "apps/api/src/routes/chat/sessions.ts";
const MUTATED_FILE = "apps/api/src/routes/chat/sessions-mutated.ts";

const body = (statement) => `export const f = async (ctx: any) => { ${statement} };`;

/** Each case: [name, path, statement, expected diagnostic count]. */
const CASES = [
  ["a create on prisma", "apps/api/src/routes/a.ts", "await prisma.tag.create({ data: {} });", 1],
  ["an update on db", "apps/api/src/routes/b.ts", "await db.tag.updateMany({ data: {} });", 1],
  [
    "a delete on domainDb",
    "apps/api/src/routes/c.ts",
    "await domainDb(ctx).tag.delete({ where: {} });",
    1,
  ],
  ["an upsert on tx", "apps/api/src/routes/nested/d.ts", "await tx.tag.upsert({});", 1],
  [
    "a write on sw.db",
    "apps/api/src/routes/e.ts",
    "await withSyncedWrite(ctx, async (sw) => sw.db.tag.createMany({ data: [] }));",
    1,
  ],
  ["raw SQL", "apps/api/src/routes/f.ts", "await prisma.$executeRaw`DELETE FROM tags`;", 1],
  [
    "reads",
    "apps/api/src/routes/g.ts",
    "await db.tag.findMany(); await db.$queryRaw`SELECT 1`;",
    0,
  ],
  [
    "another client",
    "apps/api/src/routes/h.ts",
    "await stripe.billingPortal.sessions.create({});",
    0,
  ],
  ["a domain function", "apps/api/src/routes/i.ts", "await createTag(ctx, {});", 0],
  ["a write outside routes", "apps/api/src/domains/j.ts", "await db.tag.create({});", 0],
  ["a test file", "apps/api/src/routes/k.test.ts", "await db.tag.create({});", 0],
];

let counts;

/** A function, so test bodies capture no `let`. */
const countOf = (path) => counts.get(path) ?? 0;

before(() => {
  const real = readRepoFile(REAL_FILE);
  const mutated = real.replace("db.chatSession.findFirst(", "db.chatSession.update(");
  assert.notEqual(mutated, real, `${REAL_FILE} no longer reads chatSession this way`);

  counts = lintWithPlugin(PLUGIN, MESSAGE_RE, [
    ...CASES.map(([, path, statement]) => [path, body(statement)]),
    [REAL_FILE, real],
    [MUTATED_FILE, mutated],
  ]);
});

describe("no-route-db-write Biome plugin", () => {
  for (const [name, path, , expected] of CASES) {
    it(`reports ${expected} for ${name}`, () => {
      assert.equal(countOf(path), expected);
    });
  }

  it("passes a real route and fails it with a write", () => {
    assert.equal(countOf(REAL_FILE), 0);
    assert.equal(countOf(MUTATED_FILE), 1);
  });
});
