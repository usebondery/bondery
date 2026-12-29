import { prisma } from "@bondery/db";
import { runInTransaction } from "../sync/run-in-transaction.js";
import { formatFirstSyncToken, formatSyncToken, parseSyncToken } from "./card-store.js";

/** A read-only snapshot is small and fast. These limits only guard a stuck connection. */
const SYNC_TRANSACTION = {
  isolationLevel: "RepeatableRead",
  maxWaitMs: 5000,
  timeoutMs: 30_000,
} as const;

/** One card that changed after the token the device sent. */
interface SyncChange {
  /** True for a tombstone. The device must remove the card. */
  deleted: boolean;
  etag: string;
  /** Card file name such as `{personId}.vcf`. */
  href: string;
  revision: bigint;
}

type SyncPageKind = "first" | "incremental";

type SyncChangesResult =
  /** The token is malformed, from another generation, below the tombstone floor or in the future. */
  | { kind: "invalid-token" }
  | {
      addressBookId: string;
      changes: SyncChange[];
      /** True when the answer reached the revision of its snapshot. False when it was cut short. */
      complete: boolean;
      generation: string;
      kind: "changes";
      /** First-sync pages by href. Incremental pages by revision. */
      page: SyncPageKind;
      /** Book revision of the first page of a first-sync. Unused for incremental. */
      snapshotRevision: bigint;
      /** The token the device sends next. */
      syncToken: string;
    };

interface ReadSyncChangesOptions {
  /** Most changes to return. Tokenless first-sync honors it, with a first-sync page token. */
  limit: number;
  /** The token the device sent, or null for an initial sync. */
  syncToken: string | null;
}

interface BookRow {
  generation: string;
  id: string;
  revision: bigint;
  tombstoneFloor: bigint;
}

function nextSyncToken({
  book,
  cut,
  isFirst,
  last,
  snapshotRevision,
}: {
  book: Pick<BookRow, "generation" | "revision">;
  cut: boolean;
  isFirst: boolean;
  last: { href: string; revision: bigint } | undefined;
  snapshotRevision: bigint;
}): string {
  const { generation, revision } = book;
  if (cut && last) {
    if (isFirst) {
      return formatFirstSyncToken(generation, snapshotRevision, last.href);
    }
    return formatSyncToken(generation, last.revision);
  }
  return formatSyncToken(generation, isFirst ? snapshotRevision : revision);
}

function isTokenValid(book: BookRow, parsed: NonNullable<ReturnType<typeof parseSyncToken>>) {
  if (parsed.generation !== book.generation) {
    return false;
  }
  if (parsed.kind === "first") {
    return (
      parsed.snapshotRevision >= book.tombstoneFloor && parsed.snapshotRevision <= book.revision
    );
  }
  return parsed.revision >= book.tombstoneFloor && parsed.revision <= book.revision;
}

/**
 * Reads the changes after a sync token, with the token that describes them, in one
 * `REPEATABLE READ` read-only transaction. The token never claims a change the list lacks, and the
 * list never holds a change newer than the token.
 *
 * - No token, or a first-sync page token: live cards with `href` greater than the cursor, at the
 *   snapshot revision, no tombstones. A cut continues with a first-sync token. A complete page
 *   returns the watermark at the snapshot, so later writes arrive on incremental sync.
 * - A watermark: cards with a higher revision, in revision order, tombstones included.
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

  return runInTransaction(
    prisma,
    async (tx) => {
      await tx.$executeRaw`SET TRANSACTION READ ONLY`;
      const book = await tx.carddavAddressBook.findUnique({
        select: { generation: true, id: true, revision: true, tombstoneFloor: true },
        where: { userId },
      });
      if (!book) {
        return null;
      }
      if (parsed && !isTokenValid(book, parsed)) {
        return { kind: "invalid-token" } as const;
      }

      const isFirst = parsed === null || parsed.kind === "first";
      const snapshotRevision = parsed?.kind === "first" ? parsed.snapshotRevision : book.revision;
      const cursor = parsed?.kind === "first" ? parsed.href : "";
      const watermarkRevision = parsed?.kind === "watermark" ? parsed.revision : null;

      const rows = await tx.carddavCard.findMany({
        orderBy: isFirst ? { href: "asc" } : { revision: "asc" },
        select: { deletedAt: true, etag: true, href: true, revision: true },
        take: limit + 1,
        where: isFirst
          ? {
              addressBookId: book.id,
              deletedAt: null,
              revision: { lte: snapshotRevision },
              ...(cursor === "" ? {} : { href: { gt: cursor } }),
            }
          : { addressBookId: book.id, revision: { gt: watermarkRevision ?? 0n } },
      });

      const cut = rows.length > limit;
      const sent = cut ? rows.slice(0, limit) : rows;
      const last = sent.at(-1);
      const syncTokenOut = nextSyncToken({
        book,
        cut,
        isFirst,
        last,
        snapshotRevision,
      });

      return {
        addressBookId: book.id,
        changes: sent.map((row) => ({
          deleted: row.deletedAt !== null,
          etag: row.etag,
          href: row.href,
          revision: row.revision,
        })),
        complete: !cut,
        generation: book.generation,
        kind: "changes",
        page: isFirst ? "first" : "incremental",
        snapshotRevision,
        syncToken: syncTokenOut,
      } as const;
    },
    SYNC_TRANSACTION,
  );
}

export type { SyncChange, SyncChangesResult };
export { readSyncChanges };
