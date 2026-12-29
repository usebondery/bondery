import { withSyncedWriteResult } from "../../lib/sync/synced-write.js";
import { assertOwnedPersonIds } from "./assert-owned-person-ids.js";
import { type DomainContext, DomainError } from "./context.js";
import { domainDb } from "./domain-db.js";
import { captureCurrentSyncTxid } from "./with-txid.js";

export async function upsertPeopleGroupMemberships(
  ctx: DomainContext,
  groupId: string,
  personIds: string[],
): Promise<{ addedCount: number; skippedCount: number; txid: string; serverSequence: number }> {
  const { user } = ctx;

  if (personIds.length === 0) {
    const group = await domainDb(ctx).group.findFirst({ where: { id: groupId, userId: user.id } });
    if (!group) {
      throw new DomainError("Group not found", 404, "group_not_found");
    }
    return { addedCount: 0, serverSequence: 0, skippedCount: 0, txid: "" };
  }

  const { serverSequence, value } = await withSyncedWriteResult(ctx, async (sw) => {
    const group = await sw.db.group.findFirst({ where: { id: groupId, userId: user.id } });
    if (!group) {
      throw new DomainError("Group not found", 404, "group_not_found");
    }

    await assertOwnedPersonIds({ ...ctx, db: sw.db }, personIds);

    const existingRows = await sw.db.peopleGroup.findMany({
      select: { personId: true },
      where: {
        groupId,
        personId: { in: personIds },
        userId: user.id,
      },
    });

    const existingIds = new Set(existingRows.map((row) => row.personId));
    const newPersonIds = personIds.filter((id) => !existingIds.has(id));
    const skippedCount = existingIds.size;

    if (newPersonIds.length > 0) {
      await sw.db.peopleGroup.createMany({
        data: newPersonIds.map((personId) => ({
          groupId,
          personId,
          userId: user.id,
        })),
        skipDuplicates: true,
      });
    }

    const created = await sw.db.peopleGroup.findMany({
      select: { id: true },
      where: {
        groupId,
        personId: { in: newPersonIds },
        userId: user.id,
      },
    });
    sw.touch(
      "people_groups",
      created.map((row) => row.id),
    );

    const txid = await captureCurrentSyncTxid(sw.db);
    return { addedCount: newPersonIds.length, skippedCount, txid };
  });

  return {
    addedCount: value.addedCount,
    serverSequence: serverSequence ?? 0,
    skippedCount: value.skippedCount,
    txid: value.txid,
  };
}

export async function removePeopleGroupMemberships(
  ctx: DomainContext,
  groupId: string,
  personIds: string[],
): Promise<{ removedCount: number; txid: string; serverSequence: number }> {
  const { user } = ctx;

  const { serverSequence, value: txid } = await withSyncedWriteResult(ctx, async (sw) => {
    const memberships = await sw.db.peopleGroup.findMany({
      select: { id: true },
      where: {
        groupId,
        personId: { in: personIds },
        userId: user.id,
      },
    });

    await sw.db.peopleGroup.deleteMany({
      where: {
        groupId,
        personId: { in: personIds },
        userId: user.id,
      },
    });

    sw.remove(
      "people_groups",
      memberships.map((row) => row.id),
    );

    return captureCurrentSyncTxid(sw.db);
  });

  return { removedCount: personIds.length, serverSequence: serverSequence ?? 0, txid };
}
