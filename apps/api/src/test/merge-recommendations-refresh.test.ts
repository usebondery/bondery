/**
 * Merge recommendation refresh writes in one transaction. Parallel refreshes
 * must not create duplicate pairs or fail, and a late write failure rolls back.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { prisma } from "@bondery/db";
import { refreshMergeRecommendations } from "../domains/contacts/merge-recommendations.js";
import { loadTestEnv } from "./load-test-env.js";

loadTestEnv();

const FAIL_FUNCTION = "merge_refresh_fail_delete";
const FAIL_TRIGGER = "merge_refresh_fail_delete_trigger";

describe("merge recommendation refresh", () => {
  const userId = randomUUID();
  const ctx = { user: { email: `merge-refresh-${userId}@example.test`, id: userId } };
  const leftPersonId = randomUUID();
  const rightPersonId = randomUUID();
  const extraPersonId = randomUUID();

  async function restoreDeletes(): Promise<void> {
    await prisma.$executeRawUnsafe(
      `DROP TRIGGER IF EXISTS ${FAIL_TRIGGER} ON people_merge_recommendations`,
    );
    await prisma.$executeRawUnsafe(`DROP FUNCTION IF EXISTS ${FAIL_FUNCTION}()`);
  }

  before(async () => {
    await restoreDeletes();
    await prisma.user.create({ data: { email: ctx.user.email, id: userId } });
    await prisma.people.createMany({
      data: [
        { firstName: "Ada", id: leftPersonId, lastName: "Lovelace", userId },
        { firstName: "Ada", id: rightPersonId, lastName: "Lovelace", userId },
        { firstName: "Grace", id: extraPersonId, lastName: "Hopper", userId },
      ],
    });
  });

  after(async () => {
    await restoreDeletes();
    await prisma.user.deleteMany({ where: { id: userId } });
  });

  it("lets two parallel refreshes create one pair and not fail", async () => {
    await prisma.peopleMergeRecommendation.deleteMany({ where: { userId } });

    const [first, second] = await Promise.all([
      refreshMergeRecommendations(ctx),
      refreshMergeRecommendations(ctx),
    ]);

    assert.equal(first.success, true);
    assert.equal(second.success, true);

    const rows = await prisma.peopleMergeRecommendation.findMany({ where: { userId } });
    const pairKeys = rows.map((row) => `${row.leftPersonId}|${row.rightPersonId}`);
    assert.equal(new Set(pairKeys).size, pairKeys.length);
    assert.equal(rows.length, 1);
    assert.equal(rows[0]?.isDeclined, false);
  });

  it("does not overwrite a declined recommendation", async () => {
    await prisma.peopleMergeRecommendation.deleteMany({ where: { userId } });
    await refreshMergeRecommendations(ctx);
    const [row] = await prisma.peopleMergeRecommendation.findMany({ where: { userId } });
    assert.ok(row);
    await prisma.peopleMergeRecommendation.update({
      data: { isDeclined: true },
      where: { id: row.id },
    });

    await refreshMergeRecommendations(ctx);

    const declined = await prisma.peopleMergeRecommendation.findUnique({ where: { id: row.id } });
    assert.equal(declined?.isDeclined, true);
  });

  it("finishes when a row it read is deleted before it is updated", async () => {
    await prisma.peopleMergeRecommendation.deleteMany({ where: { userId } });
    await refreshMergeRecommendations(ctx);
    const [row] = await prisma.peopleMergeRecommendation.findMany({ where: { userId } });
    assert.ok(row);

    // The delete stays open until the refresh waits on the row, so the refresh has read it.
    let refresh: ReturnType<typeof refreshMergeRecommendations> | undefined;
    await prisma.$transaction(async (tx) => {
      await tx.peopleMergeRecommendation.delete({ where: { id: row.id } });
      refresh = refreshMergeRecommendations(ctx);
      refresh.catch(() => undefined);
      const [{ pid }] = await tx.$queryRaw<{ pid: number }[]>`SELECT pg_backend_pid() AS pid`;
      let isBlocked = false;
      for (let attempt = 0; attempt < 80 && !isBlocked; attempt += 1) {
        const waiting = await tx.$queryRaw<{ count: number }[]>`
          SELECT count(*)::int AS count FROM pg_locks l
          WHERE NOT l.granted AND ${pid}::int = ANY(pg_blocking_pids(l.pid))`;
        isBlocked = (waiting[0]?.count ?? 0) > 0;
        await sleep(25);
      }
      assert.equal(isBlocked, true, "the refresh must wait on the deleted row");
    });

    assert.equal((await refresh)?.success, true);
  });

  it("rolls back recommendation writes when a late delete fails", async () => {
    await prisma.peopleMergeRecommendation.deleteMany({ where: { userId } });
    const [staleLeftPersonId, staleRightPersonId] = [extraPersonId, leftPersonId].sort(
      (left, right) => left.localeCompare(right),
    );
    await prisma.peopleMergeRecommendation.create({
      data: {
        algorithmVersion: "v1",
        isDeclined: false,
        leftPersonId: staleLeftPersonId,
        reasons: ["fullName"],
        rightPersonId: staleRightPersonId,
        score: 0.1,
        userId,
      },
    });

    await prisma.$executeRawUnsafe(`
    CREATE OR REPLACE FUNCTION ${FAIL_FUNCTION}() RETURNS trigger AS $$
    BEGIN
      IF OLD.user_id = '${userId}'::uuid THEN
        RAISE EXCEPTION 'merge refresh test: forced delete failure';
      END IF;
      RETURN OLD;
    END;
    $$ LANGUAGE plpgsql`);
    await prisma.$executeRawUnsafe(`
    CREATE TRIGGER ${FAIL_TRIGGER}
    BEFORE DELETE ON people_merge_recommendations
    FOR EACH ROW EXECUTE FUNCTION ${FAIL_FUNCTION}()`);

    try {
      await assert.rejects(() => refreshMergeRecommendations(ctx));
      const rows = await prisma.peopleMergeRecommendation.findMany({ where: { userId } });
      assert.equal(rows.length, 1);
      assert.equal(rows[0]?.score, 0.1);
    } finally {
      await restoreDeletes();
    }
  });
});
