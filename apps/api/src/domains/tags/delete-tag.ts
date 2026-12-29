import { withSyncedWrite, withSyncedWriteResult } from "../../lib/sync/synced-write.js";
import { type DomainContext, DomainError } from "../_shared/context.js";
import { captureCurrentSyncTxid } from "../_shared/with-txid.js";

export async function deleteTag(
  ctx: DomainContext,
  tagId: string,
): Promise<{ data: { deletedId: string }; txid: string; serverSequence: number }> {
  const { user } = ctx;

  const { serverSequence, value: txid } = await withSyncedWriteResult(ctx, async (sw) => {
    const memberships = await sw.db.peopleTag.findMany({
      select: { id: true },
      where: { tagId, userId: user.id },
    });

    const deleted = await sw.db.tag.deleteMany({
      where: { id: tagId, userId: user.id },
    });

    if (deleted.count === 0) {
      throw new DomainError("Tag not found", 404, "tag_not_found");
    }

    // Phone SQLite has no cascade, so membership deletes stay in the log.
    sw.remove(
      "people_tags",
      memberships.map((membership) => membership.id),
    );
    sw.remove("tags", [tagId]);
    return captureCurrentSyncTxid(sw.db);
  });

  return { data: { deletedId: tagId }, serverSequence: serverSequence ?? 0, txid };
}

/**
 * Deletes several tags in one transaction: one unknown id undoes them all. The ids are sorted, so
 * two parallel deletes lock the rows in the same order.
 */
export async function deleteTags(ctx: DomainContext, tagIds: string[]): Promise<void> {
  const ids = [...new Set(tagIds)].sort((left, right) => left.localeCompare(right));
  await withSyncedWrite(ctx, async (sw) => {
    for (const id of ids) {
      await deleteTag({ ...ctx, db: sw.db }, id);
    }
  });
}
