import { prisma } from "@bondery/db";
import { runInTransaction } from "../sync/run-in-transaction.js";
import { type AddressBookState, formatSyncToken } from "./card-store.js";

/** A read-only snapshot is small and fast. These limits only guard a stuck connection. */
const SNAPSHOT_TRANSACTION = {
  isolationLevel: "RepeatableRead",
  maxWaitMs: 5000,
  timeoutMs: 30_000,
} as const;

interface AddressBookSnapshot {
  /** Live cards, href and ETag only, ordered by href. Empty when the caller asked for none. */
  cards: { etag: string; href: string }[];
  state: AddressBookState;
}

/**
 * Reads the sync-token state and the live card list in one `REPEATABLE READ`, read-only
 * transaction. The ctag then never describes a different list than the one returned. A reconcile
 * that commits during the read is invisible to it: the snapshot holds one revision.
 *
 * @param userId Authenticated user.
 * @param includeCards Read the card list too. Depth 0 reads only the state.
 * @returns Null when the user has no address book row.
 */
async function readAddressBookSnapshot(
  userId: string,
  includeCards: boolean,
): Promise<AddressBookSnapshot | null> {
  return runInTransaction(
    prisma,
    async (tx) => {
      await tx.$executeRaw`SET TRANSACTION READ ONLY`;
      const book = await tx.carddavAddressBook.findUnique({
        select: { generation: true, id: true, revision: true },
        where: { userId },
      });
      if (!book) {
        return null;
      }

      const cards = includeCards
        ? await tx.carddavCard.findMany({
            orderBy: { href: "asc" },
            select: { etag: true, href: true },
            where: { addressBookId: book.id, deletedAt: null },
          })
        : [];
      const token = formatSyncToken(book.generation, book.revision);
      return {
        cards,
        state: {
          addressBookId: book.id,
          ctag: token,
          generation: book.generation,
          revision: book.revision,
          syncToken: token,
        },
      };
    },
    SNAPSHOT_TRANSACTION,
  );
}

/**
 * The ETag of one live card, for a PROPFIND on a card. Reads no projection.
 *
 * @param addressBookId Address book of the authenticated user.
 * @param href Card file name such as `{personId}.vcf`.
 * @returns Null when the card is missing or deleted.
 */
async function findLiveCardEtag(addressBookId: string, href: string): Promise<string | null> {
  const card = await prisma.carddavCard.findFirst({
    select: { etag: true },
    where: { addressBookId, deletedAt: null, href },
  });
  return card?.etag ?? null;
}

export type { AddressBookSnapshot };
export { findLiveCardEtag, readAddressBookSnapshot };
