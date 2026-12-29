import { discardContactAvatarFiles } from "../../lib/contacts/avatar-storage.js";
import {
  collectLinkedInLogoIds,
  discardLinkedInLogoFiles,
  findUnreferencedLinkedInLogoIds,
} from "../../lib/contacts/delete-cleanup.js";
import {
  type DeleteOrphanedInteractionsOptions,
  deleteOrphanedInteractionsForDeletedContacts,
} from "../../lib/contacts/delete-orphaned-interactions.js";
import { internal } from "../../lib/platform/errors/http-errors.js";
import {
  type SyncedWrite,
  type SyncedWriteResult,
  withSyncedWriteResult,
} from "../../lib/sync/synced-write.js";
import { awaitOrRunAfterCommit } from "../_shared/after-commit.js";
import type { DomainContext } from "../_shared/context.js";
import { captureCurrentSyncTxid } from "../_shared/with-txid.js";

/** A bulk delete reads every interaction of the user, so it can outlast the 15 s default. */
const DELETE_TRANSACTION_TIMEOUT_MS = 60_000;

interface DeletedPeople {
  deletedIds: string[];
  serverSequence: number;
  txid: string;
}

const NOTHING_DELETED: DeletedPeople = { deletedIds: [], serverSequence: 0, txid: "" };

interface DeletedRows {
  deletedIds: string[];
  txid: string;
  /** LinkedIn logo ids that no remaining contact of the user references. */
  unusedLogoIds: string[];
}

async function deletePeopleRows(
  sw: SyncedWrite,
  personIds: readonly string[],
  options: DeleteOrphanedInteractionsOptions | undefined,
): Promise<DeletedRows> {
  // The row lock makes a parallel delete of the same person wait, so only one of them counts it.
  const rows = await sw.db.$queryRaw<{ id: string }[]>`
    SELECT id::text AS id
    FROM people
    WHERE id = ANY(${personIds}::uuid[]) AND user_id = ${sw.userId}::uuid AND myself IS NOT TRUE
    ORDER BY id
    FOR UPDATE
  `;
  const deletedIds = rows.map((row) => row.id);
  if (deletedIds.length === 0) {
    return { deletedIds, txid: "", unusedLogoIds: [] };
  }

  await deleteOrphanedInteractionsForDeletedContacts(sw.db, sw.userId, deletedIds, options);
  const logoIds = await collectLinkedInLogoIds(sw.db, sw.userId, deletedIds);
  await sw.db.people.deleteMany({ where: { id: { in: deletedIds }, userId: sw.userId } });
  sw.remove("people", deletedIds);

  return {
    deletedIds,
    txid: await captureCurrentSyncTxid(sw.db),
    unusedLogoIds: await findUnreferencedLinkedInLogoIds(sw.db, sw.userId, logoIds),
  };
}

/**
 * Delete people, their orphaned interactions and the sync log entry in one transaction, then
 * delete their files.
 *
 * Phones learn about the delete only from the sync log, so the two must commit together. Files
 * cannot roll back, so they go after the commit, and a storage failure does not fail the delete:
 * the nightly file sweep removes what is left. Inside a caller's transaction the files wait for
 * that commit.
 *
 * The user's own card is never deleted.
 */
async function deletePeople(
  ctx: DomainContext,
  personIds: readonly string[],
  options?: DeleteOrphanedInteractionsOptions,
): Promise<DeletedPeople> {
  const userId = ctx.user.id;
  const uniqueIds = [...new Set(personIds)];
  if (uniqueIds.length === 0) {
    return NOTHING_DELETED;
  }

  let result: SyncedWriteResult<DeletedRows>;
  try {
    result = await withSyncedWriteResult(ctx, (sw) => deletePeopleRows(sw, uniqueIds, options), {
      timeoutMs: DELETE_TRANSACTION_TIMEOUT_MS,
    });
  } catch (error) {
    throw internal("contact_failed", error);
  }

  const { deletedIds, txid, unusedLogoIds } = result.value;
  if (deletedIds.length === 0) {
    return NOTHING_DELETED;
  }

  await awaitOrRunAfterCommit(
    ctx,
    async () => {
      await Promise.all([
        discardContactAvatarFiles(userId, deletedIds, ctx.log),
        discardLinkedInLogoFiles(userId, unusedLogoIds, ctx.log),
      ]);
    },
    "Failed to delete the files of deleted contacts",
  );

  return { deletedIds, serverSequence: result.serverSequence ?? 0, txid };
}

async function deleteContacts(
  ctx: DomainContext,
  personIds: string[],
): Promise<{ data: { deletedCount: number }; txid: string; serverSequence: number }> {
  const { deletedIds, serverSequence, txid } = await deletePeople(ctx, personIds, {
    includeParticipantlessInteractions: true,
  });
  return { data: { deletedCount: deletedIds.length }, serverSequence, txid };
}

export type { DeletedPeople };
export { deleteContacts, deletePeople };
