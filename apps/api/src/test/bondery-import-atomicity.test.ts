/**
 * A Bondery ZIP import commits every row in one transaction. Needs a migrated Postgres.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, describe, it } from "node:test";
import { prisma } from "@bondery/db";
import type { DomainContext } from "../domains/_shared/context.js";
import { applyBonderyImport } from "../domains/me/import.js";
import { resetStorageForTests, setStorageForTests } from "../lib/storage/get-storage.js";
import { failingDb } from "./failing-db.js";
import { loadTestEnv } from "./load-test-env.js";
import { aliceZipBuffer, bobMyself } from "./me-import-fixtures.js";
import { createMemoryStorage } from "./memory-storage.js";

loadTestEnv();

const userIds: string[] = [];

async function newUser(): Promise<DomainContext> {
  const id = randomUUID();
  const email = `bondery-import-${id}@example.test`;
  await prisma.user.create({ data: { email, id, name: "Bondery Import" } });
  await prisma.people.create({
    data: { ...bobMyself(), id, userId: id },
  });
  userIds.push(id);
  return { user: { email, id } };
}

after(async () => {
  resetStorageForTests();
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
});

describe("bondery ZIP import is atomic", () => {
  it("leaves no imported rows when a late membership insert fails", async () => {
    setStorageForTests(createMemoryStorage());
    const ctx = await newUser();
    const zipBuffer = await aliceZipBuffer();
    const beforePeople = await prisma.people.count({ where: { userId: ctx.user.id } });
    const beforeLog = await prisma.syncChangeLog.count({ where: { userId: ctx.user.id } });

    await assert.rejects(
      applyBonderyImport({ ...ctx, db: failingDb("peopleTag", "createManyAndReturn") }, zipBuffer),
    );

    assert.equal(await prisma.people.count({ where: { userId: ctx.user.id } }), beforePeople);
    assert.equal(await prisma.group.count({ where: { userId: ctx.user.id } }), 0);
    assert.equal(await prisma.syncChangeLog.count({ where: { userId: ctx.user.id } }), beforeLog);
  });

  it("imports the same ZIP twice without duplicating people", async () => {
    setStorageForTests(createMemoryStorage());
    const ctx = await newUser();
    const zipBuffer = await aliceZipBuffer();

    const first = await applyBonderyImport(ctx, zipBuffer);
    const peopleCount = await prisma.people.count({ where: { userId: ctx.user.id } });
    const second = await applyBonderyImport(ctx, zipBuffer);

    assert.ok(first.importResult.people.inserted > 0);
    assert.equal(second.importResult.people.inserted, 0);
    assert.equal(await prisma.people.count({ where: { userId: ctx.user.id } }), peopleCount);
  });
});
