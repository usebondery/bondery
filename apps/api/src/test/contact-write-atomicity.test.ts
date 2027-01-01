/**
 * Create and update of a contact are one transaction each. Needs a migrated Postgres.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, describe, it } from "node:test";
import { prisma } from "@bondery/db";
import type { DomainContext } from "../domains/_shared/context.js";
import { createContact } from "../domains/contacts/create-contact.js";
import { updateContact } from "../domains/contacts/update-contact.js";
import {
  assertSyncLogMatchesBootstrap,
  replaySyncLog,
} from "./assert-sync-log-matches-bootstrap.js";
import { failingDb } from "./failing-db.js";
import { loadTestEnv } from "./load-test-env.js";

loadTestEnv();

const PARALLEL_ROUNDS = 20;

const userIds: string[] = [];

async function newUser(): Promise<DomainContext> {
  const id = randomUUID();
  const email = `contact-write-${id}@example.test`;
  await prisma.user.create({ data: { email, id, name: "Contact Write" } });
  userIds.push(id);
  return { user: { email, id } };
}

function phone(value: string) {
  return { id: randomUUID(), preferred: true, prefix: "+420", type: "mobile" as const, value };
}

function editHeadline(
  ctx: DomainContext,
  personId: string,
  baseUpdatedAt: string,
  headline: string,
) {
  return updateContact(ctx, { baseUpdatedAt, patch: { headline }, personId });
}

async function snapshot(userId: string) {
  return {
    log: await prisma.syncChangeLog.count({ where: { userId } }),
    people: await prisma.people.findMany({ orderBy: { id: "asc" }, where: { userId } }),
    phones: await prisma.peoplePhone.findMany({ orderBy: { id: "asc" }, where: { userId } }),
  };
}

after(async () => {
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
});

describe("contact writes are atomic", () => {
  it("changes nothing when the phone insert of an update fails", async () => {
    const ctx = await newUser();
    const { data } = await createContact(ctx, {
      firstName: "Ada",
      phones: [phone("601111111")],
    });
    const before = await snapshot(ctx.user.id);

    await assert.rejects(
      updateContact(
        { ...ctx, db: failingDb("peoplePhone", "createMany") },
        { patch: { firstName: "Augusta", phones: [phone("602222222")] }, personId: data.personId },
      ),
    );

    assert.deepEqual(await snapshot(ctx.user.id), before);
  });

  it("leaves no person when a create fails", async () => {
    const ctx = await newUser();

    await assert.rejects(
      createContact(
        { ...ctx, db: failingDb("peoplePhone", "createMany") },
        { firstName: "Ada", phones: [phone("601111111")] },
      ),
    );

    assert.deepEqual(await snapshot(ctx.user.id), { log: 0, people: [], phones: [] });
  });

  it("applies exactly one of two parallel updates from the same version", async () => {
    const ctx = await newUser();
    const { data } = await createContact(ctx, { firstName: "Ada" });
    let baseUpdatedAt = data.contact.updatedAt;

    for (let round = 0; round < PARALLEL_ROUNDS; round += 1) {
      const results = await Promise.allSettled([
        editHeadline(ctx, data.personId, baseUpdatedAt, `left ${round}`),
        editHeadline(ctx, data.personId, baseUpdatedAt, `right ${round}`),
      ]);
      const applied = results.filter((result) => result.status === "fulfilled");
      const refused = results.filter((result) => result.status === "rejected");
      assert.equal(applied.length, 1, `round ${round}`);
      assert.equal(refused[0]?.reason.statusCode, 409, `round ${round}`);
      assert.equal(refused[0]?.reason.code, "sync_conflict");
      // The answer carries the stored version, so the next edit does not conflict with itself.
      baseUpdatedAt = applied[0]?.value.data.contact.updatedAt as string;
    }
  });

  it("answers 409 for an id that exists", async () => {
    const ctx = await newUser();
    const id = randomUUID();
    await createContact(ctx, { firstName: "Ada", id });
    const before = await snapshot(ctx.user.id);

    await assert.rejects(createContact(ctx, { firstName: "Bea", id }), {
      code: "conflict",
      statusCode: 409,
    });

    assert.deepEqual(await snapshot(ctx.user.id), before);
  });

  it("answers 400 for a geography point that the database cannot read", async () => {
    const ctx = await newUser();
    const { data } = await createContact(ctx, { firstName: "Ada" });

    await assert.rejects(
      updateContact(ctx, { patch: { gisPoint: "nowhere" }, personId: data.personId }),
      { code: "contact_location_invalid", statusCode: 400 },
    );
    await updateContact(ctx, {
      patch: { gisPoint: "SRID=4326;POINT(14.42 50.08)" },
      personId: data.personId,
    });
  });

  it("logs removed phones, emails, addresses and social handles as deletes", async () => {
    const ctx = await newUser();
    const { data } = await createContact(ctx, {
      addresses: [{ id: randomUUID(), type: "home", value: "Main Street 1" }] as never,
      emails: [{ id: randomUUID(), preferred: true, type: "work", value: "ada@example.com" }],
      firstName: "Ada",
      linkedin: "ada",
      phones: [phone("601111111")],
    });
    await assertSyncLogMatchesBootstrap(ctx.user.id);

    await updateContact(ctx, {
      patch: { addresses: [], emails: [], linkedin: null, phones: [] },
      personId: data.personId,
    });

    const replayed = await replaySyncLog(ctx.user.id);
    for (const table of [
      "people_addresses",
      "people_emails",
      "people_phones",
      "people_socials",
    ] as const) {
      assert.equal(replayed.get(table)?.size, 0, table);
    }
    await assertSyncLogMatchesBootstrap(ctx.user.id);
  });
});
