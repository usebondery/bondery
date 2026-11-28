import { prisma } from "@bondery/db";
import { formatSyncToken, parseSyncToken } from "./card-store.js";

/** A read-only snapshot is small and fast. These limits only guard a stuck connection. */
const SYNC_TRANSACTION = { maxWait: 5000, timeout: 30_000 } as const;

/** One card that changed after the token the device sent. */
interface SyncChange {
  /** True for a tombstone. The device must remove the card. */
  deleted: boolean;
  etag: string;
  /** Card file name such as `{personId}.vcf`. */
  href: string;
  revision: bigint;
}

type SyncChangesResult =
  /** The token is malformed, from another generation, below the tombstone floor or in the future. */
  | { kind: "invalid-token" }
  | {
      addressBookId: string;
      changes: SyncChange[];
      /** True when the answer reached the revision of its snapshot. False when it was cut short. */
      complete: boolean;
      kind: "changes";
      /** The token the device sends next. */
      syncToken: string;
    };

interface ReadSyncChangesOptions {
  /** Most changes to return. A tokenless sync ignores it, see below. */
  limit: number;
  /** The token the device sent, or null for an initial sync. */
  syncToken: string | null;
}

/**
 * Reads the changes after a sync token, with the token that describes them, in one
 * `REPEATABLE READ` read-only transaction. The token never claims a change the list lacks, and the
 * list never holds a change newer than the token.
 *
 * - No token: every live card, no tombstones, and the current token. The `limit` does not apply.
 *   A token cut from the middle of a first sync could fall below the tombstone floor, and the
 *   device would then loop on 403. The response byte cap guards the size instead.
 * - A token: cards with a higher revision, in revision order, tombstones included. Every change
 *   holds its own revision, so a cut after the Nth change loses nothing.
 *
 * @param userId Authenticated user.
 * @returns Null when the user has no address book row.
 */
async function readSyncChanges(
  userId: string,
  { limit, syncToken }: ReadSyncChangesOptions,
): Promise<SyncChangesResult | null> {
  const parsed = syncToken === null ? null : parseSyncToken(syncToken);
  if (syncToken !== null && parsed === null) {
    return { kind: "invalid-token" };
  }

  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SET TRANSACTION READ ONLY`;
      const book = await tx.carddavAddressBook.findUnique({
        select: { generation: true, id: true, revision: true, tombstoneFloor: true },
        where: { userId },
      });
      if (!book) {
        return null;
      }
      if (
        parsed &&
        (parsed.generation !== book.generation ||
          parsed.revision < book.tombstoneFloor ||
          parsed.revision > book.revision)
      ) {
        return { kind: "invalid-token" } as const;
      }

      const rows = await tx.carddavCard.findMany({
        orderBy: { revision: "asc" },
        select: { deletedAt: true, etag: true, href: true, revision: true },
        where: parsed
          ? { addressBookId: book.id, revision: { gt: parsed.revision } }
          : { addressBookId: book.id, deletedAt: null },
        ...(parsed ? { take: limit + 1 } : {}),
      });

      const cut = parsed !== null && rows.length > limit;
      const sent = cut ? rows.slice(0, limit) : rows;
      const last = sent.at(-1);
      return {
        addressBookId: book.id,
        changes: sent.map((row) => ({
          deleted: row.deletedAt !== null,
          etag: row.etag,
          href: row.href,
          revision: row.revision,
        })),
        complete: !cut,
        kind: "changes",
        syncToken: formatSyncToken(book.generation, cut && last ? last.revision : book.revision),
      } as const;
    },
    { ...SYNC_TRANSACTION, isolationLevel: "RepeatableRead" },
  );
}

export type { SyncChange, SyncChangesResult };
export { readSyncChanges };
