/**
 * First build, nightly drift repair and both prunes against real Postgres. Calls the job
 * functions directly, without a pg-boss instance.
 *
 * Needs a migrated Postgres. It runs in `test:api`.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { describe, it } from "node:test";
import { prisma } from "@bondery/db";
import { CARDDAV_LIMITS } from "@bondery/schemas";
import type { FastifyBaseLogger } from "fastify";
import { deleteContact } from "../../domains/contacts/delete-contact.js";
import { updateContact } from "../../domains/contacts/update-contact.js";
import { resetBossForTests, setBossForTests } from "../jobs/boss.js";
import {
  CARDDAV_FIRST_BUILD_QUEUE,
  CARDDAV_RECONCILE_FULL_QUEUE,
  enqueueCarddavFirstBuild,
} from "../jobs/carddav-jobs.js";
import { ensureJobQueues, registerJobSchedules, registerJobWorkers } from "../jobs/schedules.js";
import { AddressBookLockTimeoutError } from "./address-book-lock.js";
import { repairCardDrift } from "./drift-repair.js";
import { runCarddavFirstBuild } from "./first-build.js";
import { runCarddavNightly } from "./nightly.js";
import { pruneCardVersions, pruneTombstones } from "./prune.js";
import {
  addPeople,
  cardOf,
  newUser,
  readBook,
  reconcileToEnd,
  registerReconcileTestHooks,
} from "./reconcile-test-helpers.js";
import { reconcileUntilDone } from "./reconcile-until-done.js";

registerReconcileTestHooks();

interface LogLine {
  fields: Record<string, unknown>;
  level: "error" | "info" | "warn";
  message: string;
}

/** Collects log lines so tests can assert on them. */
function recordingLog(): { lines: LogLine[]; log: FastifyBaseLogger } {
  const lines: LogLine[] = [];
  const write =
    (level: LogLine["level"]) =>
    (fields: Record<string, unknown>, message: string): void => {
      lines.push({ fields, level, message });
    };
  const log = { error: write("error"), info: write("info"), warn: write("warn") };
  return { lines, log: log as unknown as FastifyBaseLogger };
}

async function connectDevice(userId: string): Promise<void> {
  const key = await prisma.apikey.create({
    data: { configId: "carddav", key: randomUUID(), name: "Test", referenceId: userId },
  });
  await prisma.carddavDevice.create({ data: { apiKeyId: key.id, name: "Test", userId } });
}

const DAY_MS = 86_400_000;

describe("carddav-first-build", () => {
  it("builds every card of a new user across several chunks", async () => {
    const { id } = await newUser();
    await connectDevice(id);
    const total = CARDDAV_LIMITS.reconcileChunkSize * 2 + 100;
    await prisma.people.createMany({
      data: Array.from({ length: total }, (_unused, index) => ({
        firstName: `Bulk${index}`,
        id: randomUUID(),
        userId: id,
      })),
    });
    const { lines, log } = recordingLog();

    await runCarddavFirstBuild(id, log);

    // The provisioned `myself` person is not a card.
    assert.equal(await prisma.carddavCard.count({ where: { userId: id } }), total);
    const book = await readBook(id);
    assert.equal(book.rebuildHead, null);
    assert.equal(book.revision, BigInt(total));
    assert.deepEqual(
      lines.map((line) => line.fields["outcome"]),
      ["complete"],
    );
  });

  it("ends without work while another caller holds the address-book lock", async () => {
    const { ctx, id } = await newUser();
    await connectDevice(id);
    await addPeople(ctx, 2);
    await reconcileToEnd(id);
    await addPeople(ctx, 1);

    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    let locked: () => void = () => undefined;
    const isLocked = new Promise<void>((resolve) => {
      locked = resolve;
    });
    const holder = prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM carddav_address_books WHERE user_id = ${id}::uuid FOR UPDATE`;
        locked();
        await held;
      },
      { timeout: 30_000 },
    );
    await isLocked;

    assert.equal(await reconcileUntilDone(id), "busy");
    release();
    await holder;
    assert.equal(await reconcileUntilDone(id), "complete");
  });
});

describe("enqueueCarddavFirstBuild", () => {
  it("logs and returns when the queue is unavailable", async () => {
    resetBossForTests();
    const { lines, log } = recordingLog();

    await enqueueCarddavFirstBuild(randomUUID(), log);

    assert.equal(lines.length, 1);
    assert.equal(lines[0]?.level, "error");
  });

  it("sends one job per user, keyed by the user id", async () => {
    const sent: { name: string; options: unknown }[] = [];
    setBossForTests({
      send: async (name: string, _data: unknown, options: unknown) => {
        sent.push({ name, options });
        return null;
      },
    } as never);
    const userId = randomUUID();

    await enqueueCarddavFirstBuild(userId, recordingLog().log);
    resetBossForTests();

    assert.deepEqual(sent, [
      { name: CARDDAV_FIRST_BUILD_QUEUE, options: { singletonKey: userId } },
    ]);
  });
});

describe("job registration", () => {
  function stubBoss() {
    const calls = { queues: [] as string[], schedules: [] as string[], workers: [] as string[] };
    setBossForTests({
      createQueue: async (name: string) => {
        calls.queues.push(name);
      },
      schedule: async (name: string) => {
        calls.schedules.push(name);
      },
      work: async (name: string) => {
        calls.workers.push(name);
      },
    } as never);
    return calls;
  }

  async function register(isCarddavEnabled: boolean) {
    const calls = stubBoss();
    const options = { isCarddavEnabled };
    await ensureJobQueues(options);
    await registerJobSchedules(recordingLog().log, options);
    await registerJobWorkers(recordingLog().log, options);
    resetBossForTests();
    return calls;
  }

  it("registers the CardDAV queues, workers and schedule when the switch is on", async () => {
    const calls = await register(true);

    for (const group of [calls.queues, calls.workers]) {
      assert.ok(group.includes(CARDDAV_FIRST_BUILD_QUEUE));
      assert.ok(group.includes(CARDDAV_RECONCILE_FULL_QUEUE));
    }
    assert.ok(calls.schedules.includes(CARDDAV_RECONCILE_FULL_QUEUE));
  });

  it("registers nothing for CardDAV when the switch is off", async () => {
    const calls = await register(false);

    for (const group of [calls.queues, calls.workers, calls.schedules]) {
      assert.equal(group.filter((name) => name.startsWith("carddav-")).length, 0);
    }
  });
});

describe("drift repair", () => {
  it("reports 0 on a clean book and writes nothing", async () => {
    const { ctx, id } = await newUser();
    await addPeople(ctx, 3);
    await reconcileToEnd(id);
    const before = await readBook(id);

    assert.equal(await repairCardDrift(id), 0);

    assert.equal((await readBook(id)).revision, before.revision);
  });

  it("repairs a card whose stored projection was tampered with and reports 1", async () => {
    const { ctx, id } = await newUser();
    const [target] = await addPeople(ctx, 3);
    await reconcileToEnd(id);
    const before = await readBook(id);
    const card = await cardOf(id, target as string);
    await prisma.$executeRaw`UPDATE carddav_cards SET projection = '{}'::jsonb WHERE id = ${card.id}::uuid`;

    assert.equal(await repairCardDrift(id), 1);

    const repaired = await cardOf(id, target as string);
    assert.deepEqual(repaired.projection, card.projection);
    assert.equal(repaired.etag, card.etag);
    assert.equal(repaired.revision, before.revision + 1n);
    assert.equal((await readBook(id)).revision, before.revision + 1n);
    assert.equal(await repairCardDrift(id), 0);
  });

  it("repairs a card whose stored ETag is wrong", async () => {
    const { ctx, id } = await newUser();
    const [target] = await addPeople(ctx, 2);
    await reconcileToEnd(id);
    const card = await cardOf(id, target as string);
    await prisma.$executeRaw`UPDATE carddav_cards SET etag = 'tampered' WHERE id = ${card.id}::uuid`;

    assert.equal(await repairCardDrift(id), 1);
    assert.equal((await cardOf(id, target as string)).etag, card.etag);
  });

  it("tombstones a live card whose person vanished without a log entry", async () => {
    const { ctx, id } = await newUser();
    const [target] = await addPeople(ctx, 2);
    await reconcileToEnd(id);
    await prisma.$executeRaw`DELETE FROM people WHERE id = ${target}::uuid`;

    assert.equal(await repairCardDrift(id), 1);

    const card = await cardOf(id, target as string);
    assert.ok(card.deletedAt);
    assert.equal(await repairCardDrift(id), 0);
  });

  it("does not count a change that waits in the log as drift", async () => {
    const { ctx, id } = await newUser();
    const [target] = await addPeople(ctx, 2);
    await reconcileToEnd(id);
    await updateContact(ctx, { patch: { headline: "Pending" }, personId: target as string });

    assert.equal(await repairCardDrift(id), 0);

    const card = await cardOf(id, target as string);
    assert.equal((card.projection as { headline: { title: string } }).headline.title, "Pending");
  });
});

describe("version prune", () => {
  it("keeps the current version plus the 20 newest and drops versions past 90 days", async () => {
    const { ctx, id } = await newUser();
    const [crowded, aged] = await addPeople(ctx, 2);
    await reconcileToEnd(id);
    const crowdedCard = await cardOf(id, crowded as string);
    const agedCard = await cardOf(id, aged as string);
    const now = Date.now();

    await prisma.carddavCardVersion.createMany({
      data: Array.from({ length: 25 }, (_unused, index) => ({
        cardId: crowdedCard.id,
        createdAt: new Date(now - (index + 1) * 3_600_000),
        etag: `crowded-${String(index).padStart(2, "0")}`,
        projection: {},
      })),
    });
    await prisma.carddavCardVersion.createMany({
      data: [
        { cardId: agedCard.id, createdAt: new Date(now - DAY_MS), etag: "recent", projection: {} },
        {
          cardId: agedCard.id,
          createdAt: new Date(now - 100 * DAY_MS),
          etag: "ancient",
          projection: {},
        },
      ],
    });
    // The current version is old and still stays.
    await prisma.carddavCardVersion.updateMany({
      data: { createdAt: new Date(now - 120 * DAY_MS) },
      where: { cardId: agedCard.id, etag: agedCard.etag },
    });

    const deleted = await pruneCardVersions(id);

    assert.equal(deleted, 5 + 1);
    const crowdedEtags = (
      await prisma.carddavCardVersion.findMany({ where: { cardId: crowdedCard.id } })
    ).map((row) => row.etag);
    assert.equal(crowdedEtags.length, 21);
    assert.ok(crowdedEtags.includes(crowdedCard.etag));
    assert.ok(crowdedEtags.includes("crowded-19"));
    assert.ok(!crowdedEtags.includes("crowded-20"));
    const agedEtags = (
      await prisma.carddavCardVersion.findMany({ where: { cardId: agedCard.id } })
    ).map((row) => row.etag);
    const byText = (a: string, b: string) => a.localeCompare(b);
    assert.deepEqual(agedEtags.toSorted(byText), [agedCard.etag, "recent"].toSorted(byText));
  });
});

describe("tombstone prune", () => {
  it("deletes old tombstones, raises the floor to their highest revision and keeps young ones", async () => {
    const { ctx, id } = await newUser();
    const [old, young, live] = await addPeople(ctx, 3);
    await reconcileToEnd(id);
    await deleteContact(ctx, old as string);
    await reconcileToEnd(id);
    await deleteContact(ctx, young as string);
    await reconcileToEnd(id);
    const oldCard = await cardOf(id, old as string);
    const youngCard = await cardOf(id, young as string);
    assert.ok(oldCard.deletedAt && youngCard.deletedAt);
    await prisma.carddavCard.update({
      data: { deletedAt: new Date(Date.now() - 200 * DAY_MS) },
      where: { id: oldCard.id },
    });
    await prisma.carddavCard.update({
      data: { deletedAt: new Date(Date.now() - 10 * DAY_MS) },
      where: { id: youngCard.id },
    });

    assert.equal(await pruneTombstones(id), 1);

    assert.equal(await prisma.carddavCard.count({ where: { id: oldCard.id } }), 0);
    assert.equal(await prisma.carddavCard.count({ where: { id: youngCard.id } }), 1);
    assert.ok(await cardOf(id, live as string));
    assert.equal((await readBook(id)).tombstoneFloor, oldCard.revision);
    assert.equal(await pruneTombstones(id), 0);
    assert.equal((await readBook(id)).tombstoneFloor, oldCard.revision);
  });

  it("gives up with a timeout error when the address-book lock stays busy", async () => {
    const { ctx, id } = await newUser();
    await addPeople(ctx, 1);
    await reconcileToEnd(id);

    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    let locked: () => void = () => undefined;
    const isLocked = new Promise<void>((resolve) => {
      locked = resolve;
    });
    const holder = prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM carddav_address_books WHERE user_id = ${id}::uuid FOR UPDATE`;
        locked();
        await held;
      },
      { timeout: 30_000 },
    );
    await isLocked;

    await assert.rejects(pruneTombstones(id), AddressBookLockTimeoutError);
    release();
    await holder;
  });
});

describe("carddav-reconcile-full", () => {
  it("skips users without a device and logs a clean run", async () => {
    const withDevice = await newUser();
    const withoutDevice = await newUser();
    await addPeople(withDevice.ctx, 2);
    await addPeople(withoutDevice.ctx, 2);
    await connectDevice(withDevice.id);
    const { lines, log } = recordingLog();

    const summary = await runCarddavNightly(log);

    assert.ok(summary.users >= 1);
    assert.equal(summary.failed, 0);
    assert.equal(summary.drift, 0);
    assert.equal(await prisma.carddavCard.count({ where: { userId: withDevice.id } }), 2);
    assert.equal(await prisma.carddavCard.count({ where: { userId: withoutDevice.id } }), 0);
    assert.equal(lines.filter((line) => line.level === "warn").length, 0);
    assert.equal(lines.at(-1)?.message, "carddav.nightly complete");
  });

  it("warns carddav.drift with the user id and the count, and repairs the card", async () => {
    const { ctx, id } = await newUser();
    const [target] = await addPeople(ctx, 2);
    await connectDevice(id);
    await reconcileToEnd(id);
    const card = await cardOf(id, target as string);
    await prisma.$executeRaw`UPDATE carddav_cards SET projection = '{}'::jsonb WHERE id = ${card.id}::uuid`;
    const { lines, log } = recordingLog();

    await runCarddavNightly(log);

    const drift = lines.filter((line) => line.message === "carddav.drift");
    assert.equal(drift.length, 1);
    assert.equal(drift[0]?.level, "warn");
    assert.deepEqual(drift[0]?.fields, { count: 1, userId: id });
    assert.deepEqual((await cardOf(id, target as string)).projection, card.projection);
    const summary = lines.at(-1);
    assert.equal(summary?.message, "carddav.nightly complete");
    assert.ok(Number(summary?.fields["drift"]) >= 1);
  });
});
