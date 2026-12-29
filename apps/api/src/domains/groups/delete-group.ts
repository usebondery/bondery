import { withSyncedWrite, withSyncedWriteResult } from "../../lib/sync/synced-write.js";
import { type DomainContext, DomainError } from "../_shared/context.js";
import { captureCurrentSyncTxid } from "../_shared/with-txid.js";

export async function deleteGroup(
  ctx: DomainContext,
  groupId: string,
): Promise<{ data: { deletedId: string }; txid: string; serverSequence: number }> {
  const { user } = ctx;

  const { serverSequence, value: txid } = await withSyncedWriteResult(ctx, async (sw) => {
    const deleted = await sw.db.group.deleteMany({
      where: { id: groupId, userId: user.id },
    });

    if (deleted.count === 0) {
      throw new DomainError("Group not found", 404, "group_not_found");
    }

    // Memberships cascade on the server. The phone log today records only the group delete.
    sw.remove("groups", [groupId]);
    return captureCurrentSyncTxid(sw.db);
  });

  return { data: { deletedId: groupId }, serverSequence: serverSequence ?? 0, txid };
}

/**
 * Deletes several groups in one transaction: one unknown id undoes them all. The ids are sorted, so
 * two parallel deletes lock the rows in the same order.
 */
export async function deleteGroups(ctx: DomainContext, groupIds: string[]): Promise<void> {
  const ids = [...new Set(groupIds)].sort((left, right) => left.localeCompare(right));
  await withSyncedWrite(ctx, async (sw) => {
    for (const id of ids) {
      await deleteGroup({ ...ctx, db: sw.db }, id);
    }
  });
}
