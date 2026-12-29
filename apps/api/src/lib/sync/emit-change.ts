import type { Prisma, PrismaClient } from "@bondery/db";
import { detachPromise } from "@bondery/helpers/async";
import type { SyncChange, SyncEmitMeta, SyncTableKey, SyncWakeEvent } from "@bondery/schemas/sync";
import { allocateServerSequences } from "./idempotency.js";
import { getSyncWakeRuntime, notifySyncWake } from "./wake/index.js";

/**
 * Maximum rows one server sequence may hold. `GET /sync/pull` reads at most this many rows per
 * requested sequence (`SYNC_CHANGE_LOG_ROWS_PER_SEQUENCE`), so a bigger batch could be cut in
 * the middle of a page.
 */
const SYNC_BATCH_MAX_CHANGES = 20;

function toLogRow(
  userId: string,
  serverSequence: number,
  changeIndex: number,
  change: SyncChange,
): Prisma.SyncChangeLogCreateManyInput {
  return {
    changeIndex,
    entityId: change.entityId,
    operation: change.operation,
    rowData: (change.value ?? null) as Prisma.InputJsonValue,
    serverSequence: BigInt(serverSequence),
    tableName: change.table,
    userId,
  };
}

/** Rows per `createMany` call when many batches are written at once. */
const LOG_INSERT_CHUNK_SIZE = 2000;

export function syncWakeEventFromChanges(
  serverSequence: number,
  changes: SyncChange[],
  meta?: SyncEmitMeta,
): SyncWakeEvent {
  const affectedTables = [...new Set(changes.map((change) => change.table))] as SyncTableKey[];

  return {
    affectedTables,
    serverSequence,
    ...(meta?.sourceDeviceId ? { sourceDeviceId: meta.sourceDeviceId } : {}),
  };
}

/**
 * Write many changes as consecutive sequences of at most `SYNC_BATCH_MAX_CHANGES` rows each.
 * One allocation reserves all sequences. It never notifies. Returns each batch with its
 * sequence, in order.
 *
 * `tx` must be a transaction client. The sequence row lock lasts until that transaction
 * commits, so sequence order equals commit order for each user. Without the transaction, a later
 * sequence could commit first, a pull could move its cursor past the earlier one, and skip it.
 * The caller notifies the wake bus after the commit with `notifySyncBatch`.
 */
export async function writeSyncChunks(
  tx: PrismaClient,
  userId: string,
  changes: SyncChange[],
): Promise<{ changes: SyncChange[]; serverSequence: number }[]> {
  if (changes.length === 0) {
    return [];
  }

  const batches: SyncChange[][] = [];
  for (let index = 0; index < changes.length; index += SYNC_BATCH_MAX_CHANGES) {
    batches.push(changes.slice(index, index + SYNC_BATCH_MAX_CHANGES));
  }

  const firstSequence = await allocateServerSequences(tx, userId, batches.length);
  const written = batches.map((batch, batchIndex) => ({
    changes: batch,
    serverSequence: firstSequence + batchIndex,
  }));

  const rows = written.flatMap((batch) =>
    batch.changes.map((change, changeIndex) =>
      toLogRow(userId, batch.serverSequence, changeIndex, change),
    ),
  );
  for (let index = 0; index < rows.length; index += LOG_INSERT_CHUNK_SIZE) {
    await tx.syncChangeLog.createMany({ data: rows.slice(index, index + LOG_INSERT_CHUNK_SIZE) });
  }

  return written;
}

/** Fire the wake event for a committed batch. Call it only after the transaction commits. */
export function notifySyncBatch(
  userId: string,
  serverSequence: number,
  changes: SyncChange[],
  meta?: SyncEmitMeta,
): void {
  if (getSyncWakeRuntime()) {
    detachPromise(notifySyncWake(userId, syncWakeEventFromChanges(serverSequence, changes, meta)));
  }
}

export { SYNC_BATCH_MAX_CHANGES };
