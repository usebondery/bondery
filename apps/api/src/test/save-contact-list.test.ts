/**
 * One save function for phones, emails, addresses and dates: an entry keeps its id, and only what
 * differs is written. Needs a migrated Postgres.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, describe, it } from "node:test";
import { prisma } from "@bondery/db";
import type { ContactPhoneEntry } from "@bondery/schemas";
import type { DomainContext } from "../domains/_shared/context.js";
import { createContact } from "../domains/contacts/create-contact.js";
import { updateContact } from "../domains/contacts/update-contact.js";
import { assertSyncLogMatchesBootstrap } from "./assert-sync-log-matches-bootstrap.js";
import { failingDb } from "./failing-db.js";
import { loadTestEnv } from "./load-test-env.js";

loadTestEnv();

const userIds: string[] = [];

function phone(value: string): ContactPhoneEntry {
  return { id: randomUUID(), preferred: false, prefix: "+420", type: "mobile", value };
}

async function newContactWithPhones() {
  const id = randomUUID();
  const email = `save-list-${id}@example.test`;
  await prisma.user.create({ data: { email, id, name: "Save List" } });
  userIds.push(id);
  const ctx: DomainContext = { user: { email, id } };
  const [first, second] = [phone("601111111"), phone("602222222")];
  const { data } = await createContact(ctx, { firstName: "Ada", phones: [first, second] });
  return { ctx, first, personId: data.personId, second };
}

function phonesOf(personId: string) {
  return prisma.peoplePhone.findMany({ orderBy: { sortOrder: "asc" }, where: { personId } });
}

after(async () => {
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  await prisma.$disconnect();
});

describe("saveContactList", () => {
  it("keeps the ids, and logs only the changed entry", async () => {
    const { ctx, first, personId, second } = await newContactWithPhones();
    const before = await phonesOf(personId);
    const logged = { tableName: "people_phones", userId: ctx.user.id };
    const countBefore = await prisma.syncChangeLog.count({ where: logged });

    await updateContact(ctx, {
      patch: { phones: [first, { ...second, value: "603333333" }] },
      personId,
    });

    const stored = await phonesOf(personId);
    assert.deepEqual(
      stored.map((row) => [row.id, row.value]),
      [
        [first.id, "601111111"],
        [second.id, "603333333"],
      ],
    );
    assert.deepEqual(stored[0], before[0], "an unchanged row is not written");
    assert.equal(await prisma.syncChangeLog.count({ where: logged }), countBefore + 1);
    await assertSyncLogMatchesBootstrap(ctx.user.id);
  });

  it("removes only the missing entry", async () => {
    const { ctx, personId, second } = await newContactWithPhones();
    await updateContact(ctx, { patch: { phones: [second] }, personId });
    assert.deepEqual(
      (await phonesOf(personId)).map((row) => row.id),
      [second.id],
    );
    await assertSyncLogMatchesBootstrap(ctx.user.id);
  });

  it("rejects an id of another account, and leaves that entry alone", async () => {
    const owner = await newContactWithPhones();
    const other = await newContactWithPhones();

    await assert.rejects(
      updateContact(other.ctx, {
        patch: { phones: [{ ...owner.first, value: "609999999" }] },
        personId: other.personId,
      }),
      { code: "contact_invalid" },
    );

    assert.equal((await phonesOf(owner.personId))[0]?.value, "601111111");
    assert.equal((await phonesOf(other.personId)).length, 2, "the failed save removes nothing");
  });

  it("rejects the same id twice", async () => {
    const { ctx, first, personId } = await newContactWithPhones();
    await assert.rejects(updateContact(ctx, { patch: { phones: [first, first] }, personId }), {
      code: "contact_invalid",
    });
  });

  it("changes nothing when a write fails", async () => {
    const { ctx, personId } = await newContactWithPhones();
    await assert.rejects(
      updateContact(
        { ...ctx, db: failingDb("peoplePhone", "createMany") },
        {
          patch: { phones: [phone("604444444")] },
          personId,
        },
      ),
    );
    assert.equal((await phonesOf(personId)).length, 2);
  });
});
