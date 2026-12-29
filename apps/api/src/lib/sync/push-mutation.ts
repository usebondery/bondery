/**
 * One pushed mutation is one transaction: the receipt, the change and its sync log commit
 * together, or none of them does. A push of many mutations is never one transaction, so a bad
 * change does not undo the good ones before it.
 */
import type { SyncMutation, SyncPushAppliedResult, SyncPushResult } from "@bondery/schemas/sync";
import type { DomainContext } from "../../domains/_shared/context.js";
import { domainDb } from "../../domains/_shared/domain-db.js";
import { prepareSyncMutation, resultFromCaughtSyncMutation } from "./apply-mutation.js";
import {
  claimSyncReceipt,
  completeSyncReceipt,
  findSyncReceipt,
  getLastServerSequence,
  hashSyncMutationPayload,
  type StoredSyncReceipt,
} from "./idempotency.js";
import { withSyncedWrite } from "./synced-write.js";

/** A contact delete reads every interaction of the user, so it can outlast the 15 s default. */
const DELETE_TRANSACTION_TIMEOUT_MS = 60_000;

function resultFromReceipt(
  mutationId: string,
  payloadHash: string,
  receipt: StoredSyncReceipt,
): SyncPushResult {
  if (receipt.payload_hash !== payloadHash) {
    return {
      code: "bad_request",
      error: "Idempotency payload mismatch",
      id: mutationId,
      status: "rejected",
    };
  }
  return {
    ...(receipt.result as SyncPushAppliedResult),
    id: mutationId,
    // An older receipt of a change with nothing to write holds 0, which the schema refuses.
    serverSequence: Math.max(receipt.server_sequence, 1),
    status: "duplicate",
  };
}

export async function pushSyncMutation(
  ctx: DomainContext,
  mutation: SyncMutation,
): Promise<SyncPushResult> {
  const userId = ctx.user.id;
  const payloadHash = hashSyncMutationPayload(mutation);

  // Saves the outside work and the transaction for a change that already committed.
  const stored = await findSyncReceipt(domainDb(ctx), userId, mutation.id);
  if (stored) {
    return resultFromReceipt(mutation.id, payloadHash, stored);
  }

  try {
    const apply = await prepareSyncMutation(ctx, mutation);

    return await withSyncedWrite(
      ctx,
      async (sw): Promise<SyncPushResult> => {
        // The claim comes first: a parallel push of this mutation waits on the row here.
        const claimed = await claimSyncReceipt(sw.db, {
          mutationId: mutation.id,
          mutationType: mutation.type,
          payloadHash,
          userId,
        });
        if (!claimed) {
          const receipt = await findSyncReceipt(sw.db, userId, mutation.id);
          if (!receipt) {
            throw new Error(`Sync receipt ${mutation.id} vanished after a conflicting insert`);
          }
          return resultFromReceipt(mutation.id, payloadHash, receipt);
        }

        const result = await apply({ ...ctx, db: sw.db });
        // A change that had nothing to write has no sequence of its own, and the response
        // schema needs a positive one. The head of the log is as new as this change.
        if (result.serverSequence === 0) {
          result.serverSequence = Math.max(await getLastServerSequence(sw.db, userId), 1);
        }
        await completeSyncReceipt(sw.db, {
          mutationId: mutation.id,
          result,
          serverSequence: result.serverSequence,
          userId,
        });
        return result;
      },
      mutation.type === "contact.delete" ? { timeoutMs: DELETE_TRANSACTION_TIMEOUT_MS } : undefined,
    );
  } catch (error) {
    // Mapped here, after the rollback, so a refused change leaves no receipt.
    const mapped = resultFromCaughtSyncMutation(mutation.id, error);
    if (mapped) {
      return mapped.result;
    }
    throw error;
  }
}
