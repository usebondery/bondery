/**
 * refreshLastInteraction and the interaction writes that call it (ADR 0045).
 * Needs a migrated Postgres.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, beforeEach, describe, it } from "node:test";
import { prisma } from "@bondery/db";
import { mergeContacts } from "../../domains/contacts/merge.js";
import { resetStorageForTests, setStorageForTests } from "../../lib/storage/get-storage.js";
import { withSyncedWrite } from "../../lib/sync/synced-write.js";
import {
  assertSyncLogMatchesBootstrap,
  replaySyncLog,
} from "../../test/assert-sync-log-matches-bootstrap.js";
import { loadTestEnv } from "../../test/load-test-env.js";
import { createMemoryStorage } from "../../test/memory-storage.js";
import {
  addParticipantsToInteraction,
  createInteraction,
  deleteInteraction,
  removeParticipantsFromInteraction,
  updateInteraction,
  updateInteractionDetails,
} from "./index.js";
import { refreshLastInteraction } from "./refresh-last-interaction.js";

loadTestEnv();

const DAY_MS = 24 * 60 * 60 * 1000;
const ABORT_PATTERN = /abort/u;

describe("refreshLastInteraction (real Postgres)", () => {
  const userId = randomUUID();
  const ctx = { user: { email: `lin-refresh-${userId}@example.test`, id: userId } };

  before(async () => {
    await prisma.user.create({ data: { email: ctx.user.email, id: userId } });
  });

  beforeEach(() => {
    setStorageForTests(createMemoryStorage());
  });

  after(async () => {
    resetStorageForTests();
    await prisma.user.deleteMany({ where: { id: userId } });
  });

  async function createPerson(firstName: string) {
    return prisma.people.create({
      data: { firstName, userId },
      select: { id: true },
    });
  }

  async function readPerson(personId: string) {
    return prisma.people.findFirstOrThrow({
      select: { lastInteraction: true, lastInteractionActivityId: true },
      where: { id: personId, userId },
    });
  }

  it("keeps the newer interaction when an older one is logged", async () => {
    const person = await createPerson("Newer");
    const newer = await createInteraction(ctx, {
      date: "2026-06-02T00:00:00.000Z",
      participantIds: [person.id],
      type: "Call",
    });
    await createInteraction(ctx, {
      date: "2026-01-01T00:00:00.000Z",
      participantIds: [person.id],
      type: "Call",
    });

    const row = await readPerson(person.id);
    assert.equal(row.lastInteraction?.toISOString(), "2026-06-02T00:00:00.000Z");
    assert.equal(row.lastInteractionActivityId, newer.id);
    await assertSyncLogMatchesBootstrap(userId);
  });

  it("clears the date when the linked interaction is deleted", async () => {
    const person = await createPerson("Deleted");
    const interaction = await createInteraction(ctx, {
      date: "2026-04-01T00:00:00.000Z",
      participantIds: [person.id],
      type: "Call",
    });

    await deleteInteraction(ctx, interaction.id);

    const row = await readPerson(person.id);
    assert.equal(row.lastInteraction, null);
    assert.equal(row.lastInteractionActivityId, null);
    const replayed = (await replaySyncLog(userId)).get("people")?.get(person.id);
    assert.equal(replayed?.["last_interaction"], null);
    await assertSyncLogMatchesBootstrap(userId);
  });

  it("falls back to the remaining interaction when the newest is deleted", async () => {
    const person = await createPerson("Fallback");
    const older = await createInteraction(ctx, {
      date: "2026-02-01T00:00:00.000Z",
      participantIds: [person.id],
      type: "Call",
    });
    const newer = await createInteraction(ctx, {
      date: "2026-05-01T00:00:00.000Z",
      participantIds: [person.id],
      type: "Call",
    });

    await deleteInteraction(ctx, newer.id);

    const row = await readPerson(person.id);
    assert.equal(row.lastInteraction?.toISOString(), "2026-02-01T00:00:00.000Z");
    assert.equal(row.lastInteractionActivityId, older.id);
    await assertSyncLogMatchesBootstrap(userId);
  });

  it("refreshes a removed participant whose pointer is this interaction", async () => {
    const kept = await createPerson("Kept");
    const removed = await createPerson("Removed");
    const interaction = await createInteraction(ctx, {
      date: "2026-03-15T00:00:00.000Z",
      participantIds: [kept.id, removed.id],
      type: "Meeting",
    });

    await removeParticipantsFromInteraction(ctx, interaction.id, [removed.id]);

    const removedRow = await readPerson(removed.id);
    assert.equal(removedRow.lastInteraction, null);
    assert.equal(removedRow.lastInteractionActivityId, null);
    const keptRow = await readPerson(kept.id);
    assert.equal(keptRow.lastInteractionActivityId, interaction.id);
    await assertSyncLogMatchesBootstrap(userId);
  });

  it("moves the date back only when no newer interaction remains", async () => {
    const person = await createPerson("Moved");
    const older = await createInteraction(ctx, {
      date: "2026-03-01T00:00:00.000Z",
      participantIds: [person.id],
      type: "Call",
    });
    const newer = await createInteraction(ctx, {
      date: "2026-07-01T00:00:00.000Z",
      participantIds: [person.id],
      type: "Call",
    });

    await updateInteractionDetails(ctx, newer.id, { date: "2026-01-15T00:00:00.000Z" });

    const row = await readPerson(person.id);
    assert.equal(row.lastInteraction?.toISOString(), "2026-03-01T00:00:00.000Z");
    assert.equal(row.lastInteractionActivityId, older.id);
    await assertSyncLogMatchesBootstrap(userId);
  });

  it("sets the date when a participant is added without a new date", async () => {
    const first = await createPerson("First");
    const added = await createPerson("Added");
    const interaction = await createInteraction(ctx, {
      date: "2026-08-01T00:00:00.000Z",
      participantIds: [first.id],
      type: "Coffee",
    });

    await addParticipantsToInteraction(ctx, interaction.id, [added.id]);

    const row = await readPerson(added.id);
    assert.equal(row.lastInteraction?.toISOString(), "2026-08-01T00:00:00.000Z");
    assert.equal(row.lastInteractionActivityId, interaction.id);
    await assertSyncLogMatchesBootstrap(userId);
  });

  it("sets the date when update replaces participants without a date", async () => {
    const first = await createPerson("Alpha");
    const added = await createPerson("Beta");
    const interaction = await createInteraction(ctx, {
      date: "2026-08-10T00:00:00.000Z",
      participantIds: [first.id],
      type: "Coffee",
    });

    await updateInteraction(ctx, interaction.id, { participantIds: [added.id] });

    const addedRow = await readPerson(added.id);
    assert.equal(addedRow.lastInteraction?.toISOString(), "2026-08-10T00:00:00.000Z");
    assert.equal(addedRow.lastInteractionActivityId, interaction.id);
    const firstRow = await readPerson(first.id);
    assert.equal(firstRow.lastInteraction, null);
    await assertSyncLogMatchesBootstrap(userId);
  });

  it("keeps a newer manual date", async () => {
    const person = await createPerson("Manual");
    await prisma.people.update({
      data: {
        lastInteraction: new Date("2026-09-01T00:00:00.000Z"),
        lastInteractionActivityId: null,
      },
      where: { id: person.id },
    });

    await createInteraction(ctx, {
      date: "2026-04-01T00:00:00.000Z",
      participantIds: [person.id],
      type: "Call",
    });

    const row = await readPerson(person.id);
    assert.equal(row.lastInteraction?.toISOString(), "2026-09-01T00:00:00.000Z");
    assert.equal(row.lastInteractionActivityId, null);
  });

  it("ignores an interaction more than one day ahead when an earlier one exists", async () => {
    const person = await createPerson("Future");
    const earlier = await createInteraction(ctx, {
      date: "2026-04-01T00:00:00.000Z",
      participantIds: [person.id],
      type: "Call",
    });
    const farFuture = new Date(Date.now() + 3 * DAY_MS).toISOString();
    await createInteraction(ctx, {
      date: farFuture,
      participantIds: [person.id],
      type: "Meeting",
    });

    const row = await readPerson(person.id);
    assert.equal(row.lastInteractionActivityId, earlier.id);
  });

  it("keeps a manual date when the only interaction is more than one day ahead", async () => {
    const person = await createPerson("ManualFuture");
    await prisma.people.update({
      data: {
        lastInteraction: new Date("2026-05-01T00:00:00.000Z"),
        lastInteractionActivityId: null,
      },
      where: { id: person.id },
    });
    const farFuture = new Date(Date.now() + 3 * DAY_MS).toISOString();
    await createInteraction(ctx, {
      date: farFuture,
      participantIds: [person.id],
      type: "Meeting",
    });

    const row = await readPerson(person.id);
    assert.equal(row.lastInteraction?.toISOString(), "2026-05-01T00:00:00.000Z");
    assert.equal(row.lastInteractionActivityId, null);
  });

  it("uses a far-future interaction when it is the only one", async () => {
    const person = await createPerson("OnlyFuture");
    const farFuture = new Date(Date.now() + 3 * DAY_MS);
    const interaction = await createInteraction(ctx, {
      date: farFuture.toISOString(),
      participantIds: [person.id],
      type: "Meeting",
    });

    const row = await readPerson(person.id);
    assert.equal(row.lastInteractionActivityId, interaction.id);
  });

  it("copies lastInteractionActivityId when merge takes the right date", async () => {
    const left = await createPerson("Left");
    const right = await createPerson("Right");
    const interaction = await createInteraction(ctx, {
      date: "2026-05-20T00:00:00.000Z",
      participantIds: [right.id],
      type: "Call",
    });

    await mergeContacts(ctx, { leftPersonId: left.id, rightPersonId: right.id });

    const row = await readPerson(left.id);
    assert.equal(row.lastInteraction?.toISOString(), "2026-05-20T00:00:00.000Z");
    assert.equal(row.lastInteractionActivityId, interaction.id);
  });

  it("rolls back the refresh with the mutation", async () => {
    const person = await createPerson("Rollback");
    await assert.rejects(
      withSyncedWrite(ctx, async (sw) => {
        await sw.db.interaction.create({
          data: {
            date: new Date("2026-06-01T00:00:00.000Z"),
            type: "Call",
            userId,
          },
        });
        await refreshLastInteraction({ ...ctx, db: sw.db }, [person.id]);
        throw new Error("abort");
      }),
      ABORT_PATTERN,
    );

    const row = await readPerson(person.id);
    assert.equal(row.lastInteraction, null);
  });
});
