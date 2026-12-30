import type { Group } from "@bondery/schemas";
import { internal } from "../../lib/platform/errors/http-errors.js";
import { withSyncedWriteResult } from "../../lib/sync/synced-write.js";
import { type DomainContext, DomainError } from "../_shared/context.js";
import { domainDb } from "../_shared/domain-db.js";
import { toGroupDto } from "../_shared/prisma-helpers.js";
import { captureCurrentSyncTxid } from "../_shared/with-txid.js";

export interface UpdateGroupInput {
  color?: string;
  /** An empty string clears the description. */
  description?: string;
  emoji?: string;
  label?: string;
}

export async function updateGroup(
  ctx: DomainContext,
  groupId: string,
  input: UpdateGroupInput,
): Promise<{ data: { group: Group }; txid: string; serverSequence: number }> {
  const { user } = ctx;
  const db = domainDb(ctx);

  const data: {
    color?: string | null;
    description?: string | null;
    emoji?: string | null;
    label?: string;
  } = {};
  if (input.label !== undefined) {
    data.label = input.label.trim();
  }
  if (input.description !== undefined) {
    data.description = input.description.trim() || null;
  }
  if (input.emoji !== undefined) {
    data.emoji = input.emoji.trim() || null;
  }
  if (input.color !== undefined) {
    data.color = input.color.trim() || null;
  }

  if (Object.keys(data).length === 0) {
    const existing = await db.group.findFirst({ where: { id: groupId, userId: user.id } });
    if (!existing) {
      throw new DomainError("Group not found", 404, "group_not_found");
    }
    const group = toGroupDto(existing);
    const txid = await captureCurrentSyncTxid(domainDb(ctx));
    return { data: { group }, serverSequence: 0, txid };
  }

  try {
    const { serverSequence, value } = await withSyncedWriteResult(ctx, async (sw) => {
      const [row] = await sw.db.group.updateManyAndReturn({
        data,
        where: { id: groupId, userId: user.id },
      });
      if (!row) {
        throw new DomainError("Group not found", 404, "group_not_found");
      }
      sw.touch("groups", [groupId]);
      const txid = await captureCurrentSyncTxid(sw.db);
      return { row, txid };
    });
    return {
      data: { group: toGroupDto(value.row) },
      serverSequence: serverSequence ?? 0,
      txid: value.txid,
    };
  } catch (error) {
    if (error instanceof DomainError) {
      throw error;
    }
    throw internal("group_failed", error);
  }
}
