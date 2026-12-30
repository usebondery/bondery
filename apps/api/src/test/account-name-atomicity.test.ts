/**
 * Account name writes the user row and the myself person in one transaction.
 * Needs a migrated Postgres.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, describe, it } from "node:test";
import { prisma } from "@bondery/db";
import type { DomainContext } from "../domains/_shared/context.js";
import { provisionNewUser } from "../lib/auth/provision-new-user.js";
import { updateAccountMetadata } from "../services/me/account.js";
import { failingDb } from "./failing-db.js";
import { loadTestEnv } from "./load-test-env.js";

loadTestEnv();

const userIds: string[] = [];

async function newUser(): Promise<DomainContext> {
  const id = randomUUID();
  const email = `account-name-${id}@example.test`;
  await prisma.user.create({ data: { email, id, name: "Old Name" } });
  await provisionNewUser({ email, name: "Old Name", userId: id });
  userIds.push(id);
  return { user: { email, id } };
}

after(async () => {
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
});

describe("account name writes are atomic", () => {
  it("leaves the user and myself rows unchanged when the people write fails", async () => {
    const ctx = await newUser();
    const beforeUser = await prisma.user.findUniqueOrThrow({ where: { id: ctx.user.id } });
    const beforePerson = await prisma.people.findFirstOrThrow({
      where: { myself: true, userId: ctx.user.id },
    });
    const beforeLog = await prisma.syncChangeLog.count({ where: { userId: ctx.user.id } });

    await assert.rejects(
      updateAccountMetadata(
        { ...ctx, db: failingDb("people", "updateManyAndReturn") },
        { name: "New Name" },
      ),
    );

    const afterUser = await prisma.user.findUniqueOrThrow({ where: { id: ctx.user.id } });
    const afterPerson = await prisma.people.findFirstOrThrow({
      where: { myself: true, userId: ctx.user.id },
    });
    assert.equal(afterUser.name, beforeUser.name);
    assert.equal(afterPerson.firstName, beforePerson.firstName);
    assert.equal(await prisma.syncChangeLog.count({ where: { userId: ctx.user.id } }), beforeLog);
  });

  it("writes a sync log row when the name changes", async () => {
    const ctx = await newUser();
    const beforeLog = await prisma.syncChangeLog.count({ where: { userId: ctx.user.id } });

    await updateAccountMetadata(ctx, { name: "New Name" });

    const person = await prisma.people.findFirstOrThrow({
      where: { myself: true, userId: ctx.user.id },
    });
    assert.equal(person.firstName, "New Name");
    assert.ok((await prisma.syncChangeLog.count({ where: { userId: ctx.user.id } })) > beforeLog);
  });
});
