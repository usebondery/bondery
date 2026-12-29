import type { PrismaClient } from "@bondery/db";
import type { Tag } from "@bondery/schemas";
import { conflict, internal } from "../../lib/platform/errors/http-errors.js";
import { withSyncedWriteResult } from "../../lib/sync/synced-write.js";
import type { DomainContext } from "../_shared/context.js";
import { domainDb } from "../_shared/domain-db.js";
import { isUniqueViolation, toTagDto } from "../_shared/prisma-helpers.js";
import { captureCurrentSyncTxid } from "../_shared/with-txid.js";

const DEFAULT_TAG_COLOR = "#3B82F6";

const TAG_COLORS = [
  DEFAULT_TAG_COLOR,
  "#10B981",
  "#F59E0B",
  "#EF4444",
  "#8B5CF6",
  "#EC4899",
  "#14B8A6",
  "#F97316",
  "#6366F1",
  "#84CC16",
];

async function pickNextColor(db: PrismaClient, userId: string): Promise<string> {
  const count = await db.tag.count({ where: { userId } });
  return TAG_COLORS[count % TAG_COLORS.length] ?? DEFAULT_TAG_COLOR;
}

export interface CreateTagInput {
  color?: string;
  id?: string;
  label: string;
}

export async function createTag(
  ctx: DomainContext,
  input: CreateTagInput,
): Promise<{ data: { tag: Tag }; txid: string; serverSequence: number }> {
  const { user } = ctx;
  const db = domainDb(ctx);

  const color = input.color ?? (await pickNextColor(db, user.id));

  try {
    const { serverSequence, value } = await withSyncedWriteResult(ctx, async (sw) => {
      const row = await sw.db.tag.create({
        data: {
          ...(input.id ? { id: input.id } : {}),
          color,
          label: input.label.trim(),
          userId: user.id,
        },
      });
      sw.touch("tags", [row.id]);
      const txid = await captureCurrentSyncTxid(sw.db);
      return { row, txid };
    });
    return {
      data: { tag: toTagDto(value.row) },
      serverSequence: serverSequence ?? 0,
      txid: value.txid,
    };
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw conflict("Tag label already exists", "tag_label_exists", error);
    }
    throw internal("tag_failed", error instanceof Error ? error.message : "tag_failed");
  }
}
