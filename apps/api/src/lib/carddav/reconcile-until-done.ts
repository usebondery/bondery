import { prisma } from "@bondery/db";
import { CARDDAV_LIMITS } from "@bondery/schemas";
import { reconcileAddressBook } from "./reconcile.js";

type ReconcileOutcome = "busy" | "complete";

/** Fields that move whenever a reconcile pass writes something. */
async function readProgress(userId: string): Promise<string | null> {
  const book = await prisma.carddavAddressBook.findUnique({
    select: {
      projectionVersion: true,
      rebuildAfterPersonId: true,
      reconciledThrough: true,
      revision: true,
    },
    where: { userId },
  });
  return book
    ? JSON.stringify(book, (_key, value) => (typeof value === "bigint" ? `${value}` : value))
    : null;
}

/**
 * Calls the reconciler in chunks until the cards match the change log.
 *
 * `reconcileAddressBook` answers `done: false` both when its person budget ran out and when
 * another caller holds the address-book lock. A pass that moved nothing means the lock is busy.
 * That caller then builds the book, so this function returns `busy` and lets the caller decide.
 *
 * @param userId User whose address book to reconcile.
 */
async function reconcileUntilDone(userId: string): Promise<ReconcileOutcome> {
  for (;;) {
    const before = await readProgress(userId);
    const result = await reconcileAddressBook(userId, {
      maxPersons: CARDDAV_LIMITS.reconcileChunkSize,
    });
    if (result.done) {
      return "complete";
    }
    if ((await readProgress(userId)) === before) {
      return "busy";
    }
  }
}

export type { ReconcileOutcome };
export { reconcileUntilDone };
