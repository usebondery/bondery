import type { PrismaClient } from "@bondery/db";

/**
 * Takes the next address-book revision. The increment runs in the database, so the value never
 * depends on a revision the caller read earlier in the transaction.
 *
 * @returns The new revision and the owner of the address book.
 */
async function takeNextRevision(
  tx: PrismaClient,
  bookId: string,
): Promise<{ revision: bigint; userId: string }> {
  return tx.carddavAddressBook.update({
    data: { revision: { increment: 1 } },
    select: { revision: true, userId: true },
    where: { id: bookId },
  });
}

export { takeNextRevision };
