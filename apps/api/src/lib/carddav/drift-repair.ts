import type { PrismaClient } from "@bondery/db";
import { CARDDAV_LIMITS } from "@bondery/schemas";
import { AddressBookLockTimeoutError, withAddressBookLock } from "./address-book-lock.js";
import { foldPersons } from "./fold-persons.js";
import {
  CARDDAV_PROJECTION_VERSION,
  findOrphanCardPersonIds,
  nextPersonIds,
  readHeadSequence,
} from "./reconcile.js";
import { reconcileUntilDone } from "./reconcile-until-done.js";

/** Longest a repair chunk waits for the address-book lock before the user is skipped. */
const DRIFT_LOCK_TIMEOUT_MS = 5000;
const DRIFT_TRANSACTION_TIMEOUT_MS = 60_000;

/** A chunk may find new change-log rows. It then reconciles and retries a few times. */
const MAX_PENDING_RETRIES = 3;

type ChunkResult =
  | { kind: "end" }
  | { kind: "pending" }
  | { kind: "repaired"; count: number; lastPersonId: string | null };

/**
 * Re-folds one chunk under the address-book lock. It first checks that the log is fully folded:
 * a card behind a pending change is not drift, the next reconcile would write it.
 */
function repairChunk(
  userId: string,
  pickIds: (tx: PrismaClient, bookId: string) => Promise<string[]>,
): Promise<ChunkResult | null> {
  return withAddressBookLock(
    userId,
    { lockTimeoutMs: DRIFT_LOCK_TIMEOUT_MS, transactionTimeoutMs: DRIFT_TRANSACTION_TIMEOUT_MS },
    async (tx, book): Promise<ChunkResult> => {
      const head = await readHeadSequence(tx, userId);
      if (
        book.projectionVersion < CARDDAV_PROJECTION_VERSION ||
        book.rebuildHead !== null ||
        book.reconciledThrough < head
      ) {
        return { kind: "pending" };
      }
      const ids = await pickIds(tx, book.id);
      if (ids.length === 0) {
        return { kind: "end" };
      }
      const revision = await foldPersons(tx, userId, book, ids, { verifyStored: true });
      if (revision > book.revision) {
        await tx.carddavAddressBook.update({ data: { revision }, where: { id: book.id } });
      }
      // Every written card takes one revision, so the revision gap is the card count.
      return {
        count: Number(revision) - Number(book.revision),
        kind: "repaired",
        lastPersonId: ids.at(-1) ?? null,
      };
    },
  );
}

/** Runs chunks until `pickIds` runs dry. Returns the cards it wrote. */
async function repairAll(
  userId: string,
  pickNext: (tx: PrismaClient, bookId: string, afterPersonId: string | null) => Promise<string[]>,
): Promise<number> {
  let repaired = 0;
  let after: string | null = null;
  let pendingRetries = 0;
  for (;;) {
    const cursor = after;
    const result = await repairChunk(userId, (tx, bookId) => pickNext(tx, bookId, cursor));
    if (!result || result.kind === "end") {
      return repaired;
    }
    if (result.kind === "pending") {
      pendingRetries += 1;
      if (pendingRetries > MAX_PENDING_RETRIES) {
        throw new Error(`Address book of user ${userId} keeps receiving changes`);
      }
      if ((await reconcileUntilDone(userId)) === "busy") {
        throw new AddressBookLockTimeoutError(userId);
      }
      continue;
    }
    pendingRetries = 0;
    repaired += result.count;
    after = result.lastPersonId;
  }
}

/**
 * Drift repair for one user. Re-folds every person, then every live card whose person is gone,
 * comparing the stored card with a fresh render. Only a card that differs is written, and each
 * write is a normal revision, so devices receive the corrected card. A user with no drift gets
 * no writes.
 *
 * @returns Cards the repair wrote. A healthy system returns 0.
 * @throws AddressBookLockTimeoutError when the address-book lock stays busy.
 */
async function repairCardDrift(userId: string): Promise<number> {
  const chunkSize = CARDDAV_LIMITS.reconcileChunkSize;
  const fromPersons = await repairAll(userId, (tx, _bookId, after) =>
    nextPersonIds(tx, userId, after, chunkSize),
  );
  // Tombstoned orphans leave the result set, so this query needs no cursor.
  const fromOrphans = await repairAll(userId, (tx, bookId) =>
    findOrphanCardPersonIds(tx, userId, bookId, chunkSize),
  );
  return fromPersons + fromOrphans;
}

export { repairCardDrift };
