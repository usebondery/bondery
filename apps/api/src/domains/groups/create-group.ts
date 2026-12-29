import { detachPromise } from "@bondery/helpers/async";
import type { Group } from "@bondery/schemas";
import { internal } from "../../lib/platform/errors/http-errors.js";
import { withSyncedWriteResult } from "../../lib/sync/synced-write.js";
import { maybeCaptureActivation } from "../../services/analytics/maybe-capture-activation.js";
import type { DomainContext } from "../_shared/context.js";
import { toGroupDto } from "../_shared/prisma-helpers.js";
import { captureCurrentSyncTxid } from "../_shared/with-txid.js";

export interface CreateGroupInput {
  color: string;
  emoji: string;
  id?: string;
  label: string;
}

export async function createGroup(
  ctx: DomainContext,
  input: CreateGroupInput,
): Promise<{ data: { group: Group }; txid: string; serverSequence: number }> {
  const { user } = ctx;

  try {
    const { serverSequence, value } = await withSyncedWriteResult(ctx, async (sw) => {
      const row = await sw.db.group.create({
        data: {
          ...(input.id ? { id: input.id } : {}),
          color: input.color.trim() || null,
          emoji: input.emoji.trim() || null,
          label: input.label.trim(),
          userId: user.id,
        },
      });
      sw.touch("groups", [row.id]);
      const txid = await captureCurrentSyncTxid(sw.db);
      return { row, txid };
    });

    detachPromise(maybeCaptureActivation(ctx, "first_group"));

    return {
      data: { group: toGroupDto(value.row) },
      serverSequence: serverSequence ?? 0,
      txid: value.txid,
    };
  } catch (error) {
    throw internal("group_failed", error instanceof Error ? error.message : "group_failed");
  }
}
