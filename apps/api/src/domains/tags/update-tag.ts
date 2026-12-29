import type { Tag } from "@bondery/schemas";
import { conflict, internal } from "../../lib/platform/errors/http-errors.js";
import { withSyncedWriteResult } from "../../lib/sync/synced-write.js";
import { type DomainContext, DomainError } from "../_shared/context.js";
import { domainDb } from "../_shared/domain-db.js";
import { isUniqueViolation, toTagDto } from "../_shared/prisma-helpers.js";
import { captureCurrentSyncTxid } from "../_shared/with-txid.js";

export interface UpdateTagInput {
  color?: string;
  label?: string;
}

export async function updateTag(
  ctx: DomainContext,
  tagId: string,
  input: UpdateTagInput,
): Promise<{ data: { tag: Tag }; txid: string; serverSequence: number }> {
  const { user } = ctx;
  const db = domainDb(ctx);

  const data: { color?: string; label?: string } = {};
  if (input.label !== undefined) {
    data.label = input.label.trim();
  }
  if (input.color !== undefined) {
    data.color = input.color;
  }

  if (Object.keys(data).length === 0) {
    const existing = await db.tag.findFirst({ where: { id: tagId, userId: user.id } });
    if (!existing) {
      throw new DomainError("Tag not found", 404, "tag_not_found");
    }
    const tag = toTagDto(existing);
    const txid = await captureCurrentSyncTxid(domainDb(ctx));
    return { data: { tag }, serverSequence: 0, txid };
  }

  try {
    const { serverSequence, value } = await withSyncedWriteResult(ctx, async (sw) => {
      const [row] = await sw.db.tag.updateManyAndReturn({
        data,
        where: { id: tagId, userId: user.id },
      });
      if (!row) {
        throw new DomainError("Tag not found", 404, "tag_not_found");
      }
      sw.touch("tags", [tagId]);
      const txid = await captureCurrentSyncTxid(sw.db);
      return { row, txid };
    });
    return {
      data: { tag: toTagDto(value.row) },
      serverSequence: serverSequence ?? 0,
      txid: value.txid,
    };
  } catch (error) {
    if (error instanceof DomainError) {
      throw error;
    }
    if (isUniqueViolation(error)) {
      throw conflict("Tag label already exists", "tag_label_exists", error);
    }
    throw internal("tag_failed", error instanceof Error ? error.message : "tag_failed");
  }
}
