/**
 * Migration 20261224010000_clear_guessed_last_interaction.
 * Needs a migrated Postgres. The test re-runs the SQL so seeded rows see the predicate.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { prisma } from "@bondery/db";
import { loadTestEnv } from "./load-test-env.js";

loadTestEnv();

const MIGRATION_SQL = path.resolve(
  import.meta.dirname,
  "../../../../packages/db/prisma/migrations/20261224010000_clear_guessed_last_interaction/migration.sql",
);

describe("clear guessed last_interaction migration", () => {
  const userId = randomUUID();
  const guessedId = randomUUID();
  const manualId = randomUUID();
  const linkedId = randomUUID();
  const interactionId = randomUUID();
  const createdAt = new Date("2026-01-01T00:00:00.000Z");

  before(async () => {
    await prisma.user.create({
      data: { email: `lin-mig-${userId}@example.test`, id: userId },
    });
    await prisma.$executeRaw`
      INSERT INTO sync_user_sequence (user_id, last_sequence, bootstrap_floor)
      VALUES (${userId}::uuid, 4, 0)
    `;
    await prisma.interaction.create({
      data: {
        date: createdAt,
        id: interactionId,
        type: "Call",
        userId,
      },
    });
    await prisma.people.create({
      data: {
        createdAt,
        firstName: "Guessed",
        id: guessedId,
        lastInteraction: new Date(createdAt.getTime() + 3000),
        lastInteractionActivityId: null,
        userId,
      },
    });
    await prisma.people.create({
      data: {
        createdAt,
        firstName: "Manual",
        id: manualId,
        lastInteraction: new Date(createdAt.getTime() + 60_000),
        lastInteractionActivityId: null,
        userId,
      },
    });
    await prisma.people.create({
      data: {
        createdAt,
        firstName: "Linked",
        id: linkedId,
        lastInteraction: new Date(createdAt.getTime() + 2000),
        lastInteractionActivityId: interactionId,
        userId,
      },
    });
  });

  after(async () => {
    await prisma.user.deleteMany({ where: { id: userId } });
  });

  async function runMigration() {
    const sql = await readFile(MIGRATION_SQL, "utf8");
    await prisma.$executeRawUnsafe(sql);
  }

  it("clears only fingerprint rows, raises bootstrap_floor, and is a no-op on a second run", async () => {
    await runMigration();

    const guessed = await prisma.people.findFirstOrThrow({ where: { id: guessedId } });
    const manual = await prisma.people.findFirstOrThrow({ where: { id: manualId } });
    const linked = await prisma.people.findFirstOrThrow({ where: { id: linkedId } });
    assert.equal(guessed.lastInteraction, null);
    assert.equal(
      manual.lastInteraction?.toISOString(),
      new Date(createdAt.getTime() + 60_000).toISOString(),
    );
    assert.equal(
      linked.lastInteraction?.toISOString(),
      new Date(createdAt.getTime() + 2000).toISOString(),
    );
    assert.equal(linked.lastInteractionActivityId, interactionId);

    const sequence = await prisma.$queryRaw<
      Array<{ bootstrap_floor: bigint; last_sequence: bigint }>
    >`
      SELECT last_sequence, bootstrap_floor
      FROM sync_user_sequence
      WHERE user_id = ${userId}::uuid
    `;
    assert.equal(Number(sequence[0]?.last_sequence), 5);
    assert.equal(Number(sequence[0]?.bootstrap_floor), 5);

    await runMigration();

    const guessedAgain = await prisma.people.findFirstOrThrow({ where: { id: guessedId } });
    const manualAgain = await prisma.people.findFirstOrThrow({ where: { id: manualId } });
    assert.equal(guessedAgain.lastInteraction, null);
    assert.equal(
      manualAgain.lastInteraction?.toISOString(),
      new Date(createdAt.getTime() + 60_000).toISOString(),
    );

    const sequenceAgain = await prisma.$queryRaw<
      Array<{ bootstrap_floor: bigint; last_sequence: bigint }>
    >`
      SELECT last_sequence, bootstrap_floor
      FROM sync_user_sequence
      WHERE user_id = ${userId}::uuid
    `;
    assert.equal(Number(sequenceAgain[0]?.last_sequence), 5);
    assert.equal(Number(sequenceAgain[0]?.bootstrap_floor), 5);
  });
});
