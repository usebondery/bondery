/**
 * An extension save and a LinkedIn enrich are one transaction each. Needs a migrated Postgres.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, describe, it } from "node:test";
import { prisma } from "@bondery/db";
import type { DomainContext } from "../domains/_shared/context.js";
import { createContact } from "../domains/contacts/create-contact.js";
import { enrichContact } from "../domains/contacts/enrichment/enrich.js";
import { upsertContactFromExtension } from "../domains/contacts/extension-upsert.js";
import { assertSyncLogMatchesBootstrap } from "./assert-sync-log-matches-bootstrap.js";
import { failingDb, INJECTED_FAILURE } from "./failing-db.js";
import { loadTestEnv } from "./load-test-env.js";

loadTestEnv();

const INJECTED = new RegExp(INJECTED_FAILURE, "u");
const PARALLEL_ROUNDS = 10;
const userIds: string[] = [];

async function newUser(): Promise<DomainContext> {
  const id = randomUUID();
  const email = `extension-atomic-${id}@example.test`;
  await prisma.user.create({ data: { email, id, name: "Extension Atomic" } });
  userIds.push(id);
  return { user: { email, id } };
}

/** The context whose history insert throws, the last step of a save. */
const failingHistory = (ctx: DomainContext): DomainContext => ({
  ...ctx,
  db: failingDb("peopleWorkHistory", "createMany"),
});

const save = {
  firstName: "Grace",
  headline: "Rear Admiral",
  linkedin: "grace-hopper",
  workHistory: [{ companyName: "Navy", title: "Officer" }],
};

async function counts(userId: string) {
  return {
    groups: await prisma.group.count({ where: { userId } }),
    log: await prisma.syncChangeLog.count({ where: { userId } }),
    memberships: await prisma.peopleGroup.count({ where: { userId } }),
    people: await prisma.people.count({ where: { userId } }),
    work: await prisma.peopleWorkHistory.count({ where: { userId } }),
  };
}

const fields = (id: string) =>
  prisma.people.findUniqueOrThrow({
    select: { firstName: true, headline: true, updatedAt: true },
    where: { id },
  });

after(async () => {
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
});

describe("extension save is one transaction", () => {
  it("leaves no contact, group or log row when a new save fails, and the retry has all", async () => {
    const ctx = await newUser();
    const before = await counts(ctx.user.id);

    await assert.rejects(upsertContactFromExtension(failingHistory(ctx), save), INJECTED);
    assert.deepEqual(await counts(ctx.user.id), before);

    const saved = await upsertContactFromExtension(ctx, save);
    assert.equal(saved.existed, false);
    const done = await counts(ctx.user.id);
    assert.deepEqual(
      { memberships: done.memberships, people: done.people, work: done.work },
      { memberships: 1, people: 1, work: 1 },
    );
    await assertSyncLogMatchesBootstrap(ctx.user.id);
  });

  it("keeps the old fields when a save of a known contact fails", async () => {
    const ctx = await newUser();
    const { data } = await createContact(ctx, { firstName: "Grace", linkedin: save.linkedin });
    const before = await fields(data.personId);
    const beforeCounts = await counts(ctx.user.id);

    await assert.rejects(upsertContactFromExtension(failingHistory(ctx), save), INJECTED);

    assert.deepEqual(await fields(data.personId), before);
    assert.deepEqual(await counts(ctx.user.id), beforeCounts);
  });

  it("makes one contact from two parallel saves of one new handle", async () => {
    const ctx = await newUser();
    for (let round = 0; round < PARALLEL_ROUNDS; round += 1) {
      const input = { ...save, linkedin: `parallel-${round}` };
      const results = await Promise.all([
        upsertContactFromExtension(ctx, input),
        upsertContactFromExtension(ctx, input),
      ]);

      const rows = await prisma.peopleSocial.findMany({
        where: { handle: input.linkedin, userId: ctx.user.id },
      });
      assert.equal(rows.length, 1, `round ${round}`);
      assert.equal(results.filter((result) => result.existed).length, 1);
    }
    assert.equal(await prisma.people.count({ where: { userId: ctx.user.id } }), PARALLEL_ROUNDS);
    await assertSyncLogMatchesBootstrap(ctx.user.id);
  });

  it("saves the contact when the photo cannot be downloaded", async () => {
    const ctx = await newUser();

    const saved = await upsertContactFromExtension(ctx, {
      ...save,
      profileImageUrl: "http://127.0.0.1:1/photo.jpg",
    });

    assert.equal(saved.existed, false);
    assert.equal((await counts(ctx.user.id)).work, 1);
  });
});

describe("enrich is one transaction", () => {
  const enrich = {
    firstName: "Augusta",
    headline: "Countess",
    workHistory: [{ companyName: "Analytical", title: "Programmer" }],
  };

  it("keeps the old fields and history when it fails, and the retry applies both", async () => {
    const ctx = await newUser();
    const { data } = await createContact(ctx, { firstName: "Ada" });
    const before = await fields(data.personId);
    const beforeCounts = await counts(ctx.user.id);

    await assert.rejects(enrichContact(failingHistory(ctx), data.personId, enrich), INJECTED);
    assert.deepEqual(await fields(data.personId), before);
    assert.deepEqual(await counts(ctx.user.id), beforeCounts);

    await enrichContact(ctx, data.personId, enrich);
    const row = await fields(data.personId);
    assert.equal(row.firstName, "Augusta");
    assert.equal(row.headline, "Countess");
    assert.equal((await counts(ctx.user.id)).work, 1);
    await assertSyncLogMatchesBootstrap(ctx.user.id);
  });

  it("keeps the history when a field write fails", async () => {
    const ctx = await newUser();
    const { data } = await createContact(ctx, { firstName: "Ada" });

    await assert.rejects(
      enrichContact({ ...ctx, db: failingDb("people", "updateMany") }, data.personId, enrich),
      INJECTED,
    );

    assert.equal((await counts(ctx.user.id)).work, 0);
  });

  it("saves the fields when the photo cannot be downloaded", async () => {
    const ctx = await newUser();
    const { data } = await createContact(ctx, { firstName: "Ada" });

    await enrichContact(ctx, data.personId, {
      ...enrich,
      profileImageUrl: "http://127.0.0.1:1/photo.jpg",
    });

    assert.equal((await fields(data.personId)).firstName, "Augusta");
  });
});
