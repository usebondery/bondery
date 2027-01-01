/**
 * Replacing important dates is one transaction. Needs a migrated Postgres.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, describe, it } from "node:test";
import { prisma } from "@bondery/db";
import type { DomainContext } from "../domains/_shared/context.js";
import { DomainError } from "../domains/_shared/context.js";
import { replaceImportantDates } from "../domains/contacts/important-dates.js";
import { loadTestEnv } from "./load-test-env.js";

loadTestEnv();

const userIds: string[] = [];

async function newUser(): Promise<DomainContext> {
  const id = randomUUID();
  const email = `important-dates-${id}@example.test`;
  await prisma.user.create({ data: { email, id, name: "Important Dates" } });
  userIds.push(id);
  return { user: { email, id } };
}

after(async () => {
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
});

describe("important date writes are atomic", () => {
  it("keeps the old dates when the new list has a duplicate id", async () => {
    const ctx = await newUser();
    const person = await prisma.people.create({
      data: { firstName: "Ada", id: randomUUID(), userId: ctx.user.id },
    });
    await replaceImportantDates(ctx, person.id, [
      { date: "1990-05-17", id: randomUUID(), type: "birthday" },
    ]);
    const beforeDates = await prisma.peopleImportantDate.findMany({
      orderBy: { id: "asc" },
      where: { personId: person.id, userId: ctx.user.id },
    });
    const beforeLog = await prisma.syncChangeLog.count({ where: { userId: ctx.user.id } });
    const duplicateId = randomUUID();

    await assert.rejects(
      replaceImportantDates(ctx, person.id, [
        { date: "1991-01-01", id: duplicateId, type: "birthday" },
        { date: "1992-01-01", id: duplicateId, type: "other" },
      ]),
      (error: unknown) => {
        assert.ok(error instanceof DomainError);
        assert.equal(error.statusCode, 409);
        assert.equal(error.code, "important_date_duplicate");
        return true;
      },
    );

    assert.deepEqual(
      await prisma.peopleImportantDate.findMany({
        orderBy: { id: "asc" },
        where: { personId: person.id, userId: ctx.user.id },
      }),
      beforeDates,
    );
    assert.equal(await prisma.syncChangeLog.count({ where: { userId: ctx.user.id } }), beforeLog);
  });
});
