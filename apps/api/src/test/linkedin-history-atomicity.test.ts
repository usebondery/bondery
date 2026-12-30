/**
 * LinkedIn history and enrich queue writes are one transaction each.
 * Needs a migrated Postgres.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, describe, it } from "node:test";
import { prisma } from "@bondery/db";
import type { DomainContext } from "../domains/_shared/context.js";
import { DomainError } from "../domains/_shared/context.js";
import { initEnrichQueue } from "../domains/contacts/enrichment/enrich-queue.js";
import { upsertLinkedInWorkHistory } from "../domains/contacts/enrichment/linkedin-data.js";
import { upsertLinkedInHistory } from "../lib/import/linkedin-helpers.js";
import { failingDb } from "./failing-db.js";
import { loadTestEnv } from "./load-test-env.js";

loadTestEnv();

const userIds: string[] = [];

async function newUser(): Promise<DomainContext> {
  const id = randomUUID();
  const email = `linkedin-history-${id}@example.test`;
  await prisma.user.create({ data: { email, id, name: "LinkedIn History" } });
  userIds.push(id);
  return { user: { email, id } };
}

after(async () => {
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
});

describe("linkedIn history writes are atomic", () => {
  it("keeps old work history when the insert fails", async () => {
    const ctx = await newUser();
    const person = await prisma.people.create({
      data: { firstName: "Ada", id: randomUUID(), userId: ctx.user.id },
    });
    await upsertLinkedInHistory(prisma, {
      educationHistory: undefined,
      linkedinBio: "bio",
      personId: person.id,
      userId: ctx.user.id,
      workHistory: [{ companyName: "Old Co", title: "Engineer" }],
    });
    const before = await prisma.peopleWorkHistory.findMany({
      orderBy: { id: "asc" },
      where: { userId: ctx.user.id },
    });

    await assert.rejects(
      upsertLinkedInHistory(failingDb("peopleWorkHistory", "createMany"), {
        educationHistory: undefined,
        linkedinBio: "bio",
        personId: person.id,
        userId: ctx.user.id,
        workHistory: [{ companyName: "New Co", title: "Lead" }],
      }),
    );

    assert.deepEqual(
      await prisma.peopleWorkHistory.findMany({
        orderBy: { id: "asc" },
        where: { userId: ctx.user.id },
      }),
      before,
    );
  });

  it("keeps old work history when upsertLinkedInWorkHistory insert fails", async () => {
    const ctx = await newUser();
    const person = await prisma.people.create({
      data: { firstName: "Ada", id: randomUUID(), userId: ctx.user.id },
    });
    await upsertLinkedInWorkHistory(ctx, person.id, [{ companyName: "Old Co", title: "Engineer" }]);
    const before = await prisma.peopleWorkHistory.findMany({
      orderBy: { id: "asc" },
      where: { userId: ctx.user.id },
    });

    await assert.rejects(
      upsertLinkedInWorkHistory(
        { ...ctx, db: failingDb("peopleWorkHistory", "createMany") },
        person.id,
        [{ companyName: "New Co", title: "Lead" }],
      ),
    );

    assert.deepEqual(
      await prisma.peopleWorkHistory.findMany({
        orderBy: { id: "asc" },
        where: { userId: ctx.user.id },
      }),
      before,
    );
  });
});

describe("enrich queue writes are atomic", () => {
  it("does not empty the queue when the contact is missing", async () => {
    const ctx = await newUser();
    const person = await prisma.people.create({
      data: { firstName: "Ada", id: randomUUID(), userId: ctx.user.id },
    });
    await prisma.linkedinEnrichQueue.create({
      data: { personId: person.id, status: "pending", userId: ctx.user.id },
    });

    await assert.rejects(initEnrichQueue(ctx, randomUUID()), (error: unknown) => {
      assert.ok(error instanceof DomainError);
      assert.equal(error.statusCode, 404);
      return true;
    });

    assert.equal(await prisma.linkedinEnrichQueue.count({ where: { userId: ctx.user.id } }), 1);
  });

  it("keeps the old queue when the insert fails", async () => {
    const ctx = await newUser();
    const person = await prisma.people.create({
      data: { firstName: "Ada", id: randomUUID(), userId: ctx.user.id },
    });
    await prisma.peopleSocial.create({
      data: {
        handle: "ada",
        personId: person.id,
        platform: "linkedin",
        userId: ctx.user.id,
      },
    });
    await prisma.linkedinEnrichQueue.create({
      data: { personId: person.id, status: "completed", userId: ctx.user.id },
    });
    const before = await prisma.linkedinEnrichQueue.findMany({
      orderBy: { id: "asc" },
      where: { userId: ctx.user.id },
    });

    await assert.rejects(
      initEnrichQueue({ ...ctx, db: failingDb("linkedinEnrichQueue", "createMany") }),
    );

    assert.deepEqual(
      await prisma.linkedinEnrichQueue.findMany({
        orderBy: { id: "asc" },
        where: { userId: ctx.user.id },
      }),
      before,
    );
  });

  it("lets two parallel starts fill the queue once", async () => {
    const ctx = await newUser();
    const person = await prisma.people.create({
      data: { firstName: "Ada", id: randomUUID(), userId: ctx.user.id },
    });
    await prisma.peopleSocial.create({
      data: {
        handle: "ada",
        personId: person.id,
        platform: "linkedin",
        userId: ctx.user.id,
      },
    });

    const [first, second] = await Promise.all([initEnrichQueue(ctx), initEnrichQueue(ctx)]);

    assert.equal(first.totalEligible, 1);
    assert.equal(second.totalEligible, 1);
    assert.equal(await prisma.linkedinEnrichQueue.count({ where: { userId: ctx.user.id } }), 1);
  });
});
