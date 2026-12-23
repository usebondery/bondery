import { buildTagDeleteChange } from "../../lib/sync/build-changes.js";
import { emitSyncBatch } from "../../lib/sync/emit-change.js";
import { type DomainContext, DomainError, syncEmitMetaFromContext } from "../_shared/context.js";
import { domainDb } from "../_shared/domain-db.js";
import { captureCurrentSyncTxid } from "../_shared/with-txid.js";

export async function deleteTag(
  ctx: DomainContext,
  tagId: string,
): Promise<{ data: { deletedId: string }; txid: string; serverSequence: number }> {
  const { user } = ctx;
  const db = domainDb(ctx);

  const memberships = await db.peopleTag.findMany({
    select: { id: true },
    where: { tagId, userId: user.id },
  });

  const deleted = await db.tag.deleteMany({
    where: { id: tagId, userId: user.id },
  });

  if (deleted.count === 0) {
    throw new DomainError("Tag not found", 404, "tag_not_found");
  }

  const txid = await captureCurrentSyncTxid(domainDb(ctx));
  const serverSequence =
    (await emitSyncBatch(
      user.id,
      [
        ...memberships.map((membership) => ({
          entityId: membership.id,
          operation: "delete" as const,
          table: "people_tags" as const,
          value: null,
        })),
        buildTagDeleteChange(tagId),
      ],
      syncEmitMetaFromContext(ctx),
    )) ?? 0;
  return { data: { deletedId: tagId }, serverSequence, txid };
}
