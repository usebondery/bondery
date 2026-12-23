import { prisma } from "@bondery/db";
import { CARDDAV_LIMITS } from "@bondery/schemas";
import { withAddressBookLock } from "./address-book-lock.js";

const PRUNE_LOCK_TIMEOUT_MS = 5000;
const PRUNE_TRANSACTION_TIMEOUT_MS = 60_000;

/**
 * Deletes card versions the conflict rules no longer need. Per card it keeps the version of the
 * current ETag, plus the newest `versionsPerCard` older ones, and drops every older version
 * past `versionRetentionDays`. A version row only serves as a merge base, so no lock is needed.
 *
 * @returns Rows deleted.
 */
async function pruneCardVersions(userId: string): Promise<number> {
  return prisma.$executeRaw`
    WITH candidates AS (
      SELECT v.card_id, v.etag, v.created_at,
             row_number() OVER (
               PARTITION BY v.card_id ORDER BY v.created_at DESC, v.etag DESC
             ) AS recency
      FROM carddav_card_versions v
      JOIN carddav_cards c ON c.id = v.card_id
      WHERE c.user_id = ${userId}::uuid AND v.etag <> c.etag
    ), doomed AS (
      SELECT card_id, etag FROM candidates
      WHERE recency > ${CARDDAV_LIMITS.versionsPerCard}
         OR created_at < now() - make_interval(days => ${CARDDAV_LIMITS.versionRetentionDays})
    )
    DELETE FROM carddav_card_versions v
    USING doomed d
    WHERE v.card_id = d.card_id AND v.etag = d.etag
  `;
}

/**
 * Deletes tombstones older than `tombstoneRetentionDays` and raises `tombstone_floor` to the
 * highest revision it deleted, in one transaction under the address-book lock. A token below
 * the floor then answers 403 and the device syncs from scratch.
 *
 * @returns Tombstones deleted.
 */
async function pruneTombstones(userId: string): Promise<number> {
  const cutoff = new Date(Date.now() - CARDDAV_LIMITS.tombstoneRetentionDays * 86_400_000);
  const deleted = await withAddressBookLock(
    userId,
    { lockTimeoutMs: PRUNE_LOCK_TIMEOUT_MS, transactionTimeoutMs: PRUNE_TRANSACTION_TIMEOUT_MS },
    async (tx, book) => {
      const where = { addressBookId: book.id, deletedAt: { lt: cutoff }, userId };
      const highest = await tx.carddavCard.aggregate({
        _count: true,
        _max: { revision: true },
        where,
      });
      const floor = highest._max.revision;
      if (floor === null) {
        return 0;
      }
      await tx.carddavCard.deleteMany({ where });
      await tx.$executeRaw`
        UPDATE carddav_address_books
        SET tombstone_floor = GREATEST(tombstone_floor, ${floor})
        WHERE id = ${book.id}::uuid
      `;
      return highest._count;
    },
  );
  return deleted ?? 0;
}

export { pruneCardVersions, pruneTombstones };
