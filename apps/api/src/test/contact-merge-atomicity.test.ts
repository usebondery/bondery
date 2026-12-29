/**
 * A merge is one transaction: both contacts, their child rows and the sync log change
 * together. Needs a migrated Postgres.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, describe, it } from "node:test";
import { prisma } from "@bondery/db";
import type { DomainContext } from "../domains/_shared/context.js";
import { createContact } from "../domains/contacts/create-contact.js";
import { replaceImportantDates } from "../domains/contacts/important-dates.js";
import { mergeContacts } from "../domains/contacts/merge.js";
import { addGroupMembers, createGroup } from "../domains/groups/index.js";
import {
  assertSyncLogMatchesBootstrap,
  replaySyncLog,
} from "./assert-sync-log-matches-bootstrap.js";
import { failingDb } from "./failing-db.js";
import { loadTestEnv } from "./load-test-env.js";

loadTestEnv();

const userIds: string[] = [];

async function newContact(ctx: DomainContext, firstName: string, digit: string) {
  const { data } = await createContact(ctx, {
    emails: [{ preferred: true, type: "work", value: `${firstName}@example.com` }],
    firstName,
    linkedin: firstName,
    phones: [{ preferred: true, prefix: "+420", type: "mobile", value: `60${digit.repeat(7)}` }],
  });
  await replaceImportantDates(ctx, data.personId, [
    { date: `1990-01-0${digit}`, type: "birthday" },
  ]);
  return data.personId;
}

/** Two contacts with every kind of child row that a merge moves, and a friend of both. */
async function newPair() {
  const id = randomUUID();
  const email = `contact-merge-${id}@example.test`;
  await prisma.user.create({ data: { email, id, name: "Contact Merge" } });
  userIds.push(id);
  const ctx: DomainContext = { user: { email, id } };

  const left = await newContact(ctx, "ada", "1");
  const right = await newContact(ctx, "bea", "2");
  const friend = (await createContact(ctx, { firstName: "Cora" })).data.personId;

  const { data } = await createGroup(ctx, { color: "#3366cc", emoji: "*", label: "Friends" });
  await addGroupMembers(ctx, data.group.id, [right]);
  const interaction = await prisma.interaction.create({
    data: { date: new Date(), type: "Call", userId: id },
  });
  await prisma.interactionParticipant.createMany({
    data: [{ interactionId: interaction.id, personId: right }],
  });
  const relation = (sourcePersonId: string, targetPersonId: string) => ({
    relationshipType: "friend",
    sourcePersonId,
    targetPersonId,
    userId: id,
  });
  await prisma.peopleRelationship.createMany({
    data: [relation(left, friend), relation(right, friend), relation(left, right)],
  });

  return { ctx, friend, left, right, userId: id };
}

async function snapshot(userId: string) {
  const where = { userId };
  const orderBy = { id: "asc" } as const;
  return {
    dates: await prisma.peopleImportantDate.findMany({ orderBy, where }),
    emails: await prisma.peopleEmail.findMany({ orderBy, where }),
    groups: await prisma.peopleGroup.findMany({ orderBy, where }),
    log: await prisma.syncChangeLog.count({ where }),
    participants: await prisma.interactionParticipant.findMany({
      orderBy: { personId: "asc" },
      where: { person: { userId } },
    }),
    people: await prisma.people.findMany({ orderBy, where }),
    phones: await prisma.peoplePhone.findMany({ orderBy, where }),
    relationships: await prisma.peopleRelationship.findMany({ orderBy, where }),
    socials: await prisma.peopleSocial.findMany({ orderBy, where }),
  };
}

const RIGHT_WINS = {
  emails: "right",
  firstName: "right",
  importantDates: "right",
  linkedin: "right",
  phones: "right",
} as const;

after(async () => {
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
});

describe("merge is atomic", () => {
  for (const [step, model, method] of [
    ["the delete of the merged contact", "people", "deleteMany"],
    ["the sync log write", "syncChangeLog", "createMany"],
  ] as const) {
    it(`leaves both contacts as they were when ${step} fails`, async () => {
      const { ctx, left, right, userId } = await newPair();
      const before = await snapshot(userId);

      await assert.rejects(
        mergeContacts(
          { ...ctx, db: failingDb(model, method) },
          { conflictResolutions: RIGHT_WINS, leftPersonId: left, rightPersonId: right },
        ),
      );

      assert.deepEqual(await snapshot(userId), before);
    });
  }

  it("moves the child rows, drops duplicate relations and logs every change", async () => {
    const { ctx, friend, left, right, userId } = await newPair();

    await mergeContacts(ctx, {
      conflictResolutions: RIGHT_WINS,
      leftPersonId: left,
      rightPersonId: right,
    });

    const merged = await snapshot(userId);
    assert.deepEqual(
      merged.relationships.map((row) => [row.sourcePersonId, row.targetPersonId]),
      [[left, friend]],
    );
    assert.equal(merged.groups[0]?.personId, left);
    assert.equal(merged.participants[0]?.personId, left);
    assert.deepEqual(
      merged.socials.map((row) => row.handle),
      ["bea"],
    );
    assert.deepEqual(
      merged.emails.map((row) => row.value),
      ["bea@example.com"],
    );
    assert.equal((await replaySyncLog(userId)).get("people")?.has(right), false);
    await assertSyncLogMatchesBootstrap(userId);
  });

  it("runs one of two opposite merges of the same pair, and answers both", async () => {
    const { ctx, left, right, userId } = await newPair();

    const results = await Promise.all([
      mergeContacts(ctx, { leftPersonId: left, rightPersonId: right }),
      mergeContacts(ctx, { leftPersonId: right, rightPersonId: left }),
    ]);

    assert.equal(results[0].data.personId, results[1].data.personId);
    assert.equal(await prisma.people.count({ where: { id: { in: [left, right] } } }), 1);
    await assertSyncLogMatchesBootstrap(userId);
  });
});
