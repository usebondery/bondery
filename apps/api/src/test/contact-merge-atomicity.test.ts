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
import { withSyncedWrite } from "../lib/sync/synced-write.js";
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
    emails: [
      { id: randomUUID(), preferred: true, type: "work", value: `${firstName}@example.com` },
    ],
    firstName,
    linkedin: firstName,
    phones: [
      {
        id: randomUUID(),
        preferred: true,
        prefix: "+420",
        type: "mobile",
        value: `60${digit.repeat(7)}`,
      },
    ],
  });
  await replaceImportantDates(ctx, data.personId, [
    { date: `1990-01-0${digit}`, id: randomUUID(), type: "birthday" },
  ]);
  return data.personId;
}

/** One shared and one own tag and address for each contact. The map point is on Brno. */
async function addTagsAndAddresses(userId: string, left: string, right: string) {
  const [shared, ofLeft, ofRight] = ["Shared", "Left", "Right"].map((label) => ({
    id: randomUUID(),
    label,
    userId,
  }));
  assert.ok(shared && ofLeft && ofRight);
  const tagRow = (personId: string, tagId: string) => ({
    id: randomUUID(),
    personId,
    tagId,
    userId,
  });
  const addressRow = (personId: string, sortOrder: number, value: string) => ({
    id: randomUUID(),
    personId,
    sortOrder,
    userId,
    value,
  });
  const tagRows = [
    tagRow(left, shared.id),
    tagRow(left, ofLeft.id),
    tagRow(right, shared.id),
    tagRow(right, ofRight.id),
  ];
  const addressRows = [
    addressRow(left, 0, "Main Street 1, Prague"),
    addressRow(right, 0, "main street 1,  Prague"),
    addressRow(right, 1, "Brno"),
  ];
  const idsOf = (rows: { id: string }[]) => rows.map((row) => row.id);

  await withSyncedWrite({ user: { id: userId } }, async (sw) => {
    await sw.db.tag.createMany({ data: [shared, ofLeft, ofRight] });
    await sw.db.peopleTag.createMany({ data: tagRows });
    await sw.db.peopleAddress.createMany({ data: addressRows });
    await sw.db.$executeRaw`
      UPDATE people_addresses
      SET "gisPoint" = ST_SetSRID(ST_MakePoint(16.6, 49.2), 4326)::geography
      WHERE person_id = ${right}::uuid AND value = 'Brno'
    `;
    sw.touch("tags", idsOf([shared, ofLeft, ofRight]));
    sw.touch("people_tags", idsOf(tagRows));
    sw.touch("people_addresses", idsOf(addressRows));
  });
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
  await addTagsAndAddresses(id, left, right);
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
    addresses: await prisma.peopleAddress.findMany({ orderBy: { sortOrder: "asc" }, where }),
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
    tags: await prisma.peopleTag.findMany({ orderBy, where }),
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
    assert.deepEqual(
      merged.addresses.map((row) => [row.personId, row.value, row.sortOrder]),
      [
        [left, "Main Street 1, Prague", 0],
        [left, "Brno", 1],
      ],
    );
    const [point] = await prisma.$queryRaw<{ kept: boolean }[]>`
      SELECT "gisPoint" IS NOT NULL AS kept FROM people_addresses
      WHERE user_id = ${userId}::uuid AND value = 'Brno'
    `;
    assert.equal(point?.kept, true);
    assert.equal(merged.tags.length, 3);
    assert.ok(merged.tags.every((row) => row.personId === left));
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
