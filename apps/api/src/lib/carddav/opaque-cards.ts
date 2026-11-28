import { createHash } from "node:crypto";
import { Prisma, type PrismaClient } from "@bondery/db";
import { CARDDAV_LIMITS } from "@bondery/schemas";

/**
 * Opaque cards are group vCards from a device (`X-ADDRESSBOOKSERVER-KIND:group`). The server
 * stores the text a device sent and serves it back byte for byte. It never parses the members,
 * creates no person and never touches Bondery groups.
 *
 * Every function here expects the caller to hold the address-book row lock (`FOR UPDATE`) in
 * the transaction `tx`. That lock serializes revision writes, so no function here locks again.
 */

/** The address book a write targets. `LockedAddressBook` fits. */
interface OpaqueBook {
  id: string;
}

interface PutOpaqueCardInput {
  /** Raw vCard text, stored as received. */
  body: string;
  /** Card file name inside the address book, for example `group-1.vcf`. */
  href: string;
  /** Raw `If-Match` header value, or null when absent. */
  ifMatch: string | null;
  /** Raw `If-None-Match` header value, or null when absent. Only `*` has a meaning here. */
  ifNoneMatch: string | null;
  /** UID of the card, read from the body by the caller. */
  uid: string;
}

interface DeleteOpaqueCardInput {
  href: string;
  /** Raw `If-Match` header value, or null when absent. A delete needs it. */
  ifMatch: string | null;
}

/** Outcome of an opaque write. It carries no HTTP objects: the route maps `status` to a code. */
type OpaqueWriteResult =
  | { etag: string; revision: bigint; status: "created" | "updated" }
  | { revision: bigint; status: "deleted" }
  | { precondition: "if-match" | "if-none-match"; status: 412 }
  /** `no-uid-conflict`: another live card has the UID. `kind-mismatch`: a person card has the href. */
  | { reason: "kind-mismatch" | "no-uid-conflict"; status: 409 }
  /** `max-resource-size`: body too large. `too-many-cards`: the address book holds the maximum. */
  | { reason: "max-resource-size" | "too-many-cards"; status: 507 }
  /** Delete only: no live card at the href. */
  | { status: 404 };

/** Strong ETag of a stored body. The `-o` suffix keeps it apart from person-card ETags. */
function opaqueEtag(body: string): string {
  return `"${createHash("sha256").update(body, "utf8").digest("hex").slice(0, 32)}-o"`;
}

/**
 * True when the `If-Match` header value names `etag`. It accepts `*` and a comma-separated list.
 * The comparison is strong, so a weak validator (`W/"..."`) never matches.
 */
function ifMatchAccepts(header: string | null, etag: string): boolean {
  if (header === null) {
    return false;
  }
  return header
    .split(",")
    .map((candidate) => candidate.trim())
    .some((candidate) => candidate === "*" || candidate === etag);
}

const EXISTING_SELECT = {
  deletedAt: true,
  etag: true,
  id: true,
  kind: true,
  rawVcard: true,
  revision: true,
  uid: true,
} as const;

/**
 * Takes the next address-book revision. The increment runs in the database, so the value never
 * depends on a revision the caller read earlier in the transaction.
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

/**
 * Creates or replaces an opaque card.
 *
 * - Create: no live card at the href. `If-Match` on a missing card answers 412. A tombstone at
 *   the href is revived in place.
 * - Edit: a live card at the href. It needs `If-Match` equal to the current ETag, and
 *   `If-None-Match: *` answers 412.
 * - Caps: a body above `opaqueCardMaxBytes` or a card past `maxOpaqueCards` answers 507.
 * - A UID that another live card uses answers 409.
 *
 * @returns A typed result. Nothing is written for any status other than `created` or `updated`.
 */
async function putOpaqueCard(
  tx: PrismaClient,
  book: OpaqueBook,
  input: PutOpaqueCardInput,
): Promise<OpaqueWriteResult> {
  if (Buffer.byteLength(input.body, "utf8") > CARDDAV_LIMITS.opaqueCardMaxBytes) {
    return { reason: "max-resource-size", status: 507 };
  }

  const existing = await tx.carddavCard.findUnique({
    select: EXISTING_SELECT,
    where: { addressBookId_href: { addressBookId: book.id, href: input.href } },
  });
  const live = existing && existing.deletedAt === null ? existing : null;

  if (live) {
    if (live.kind !== "opaque") {
      return { reason: "kind-mismatch", status: 409 };
    }
    if (input.ifNoneMatch?.trim() === "*") {
      return { precondition: "if-none-match", status: 412 };
    }
    if (!ifMatchAccepts(input.ifMatch, live.etag)) {
      return { precondition: "if-match", status: 412 };
    }
  } else if (input.ifMatch !== null) {
    return { precondition: "if-match", status: 412 };
  }

  const clash = await findUidClash(tx, book.id, input.uid, existing?.id ?? null);
  if (clash?.deletedAt === null) {
    return { reason: "no-uid-conflict", status: 409 };
  }

  if (!live) {
    const liveCount = await tx.carddavCard.count({
      where: { addressBookId: book.id, deletedAt: null, kind: "opaque" },
    });
    if (liveCount >= CARDDAV_LIMITS.maxOpaqueCards) {
      return { reason: "too-many-cards", status: 507 };
    }
  }

  const etag = opaqueEtag(input.body);
  if (live && live.etag === etag && live.uid === input.uid) {
    // Same bytes: the device re-sent the card it holds. No new revision, so nothing re-syncs.
    return { etag, revision: live.revision, status: "updated" };
  }

  if (clash) {
    await releaseTombstoneUid(tx, clash.id);
  }
  const { revision, userId } = await takeNextRevision(tx, book.id);
  const data = {
    deletedAt: null,
    etag,
    kind: "opaque" as const,
    personId: null,
    photoVersion: null,
    projection: Prisma.DbNull,
    rawVcard: input.body,
    revision,
    uid: input.uid,
  };

  if (existing) {
    await tx.carddavCard.update({
      data,
      where: { id: existing.id },
    });
  } else {
    await tx.carddavCard.create({
      data: { ...data, addressBookId: book.id, href: input.href, userId },
    });
  }
  return { etag, revision, status: live ? "updated" : "created" };
}

/**
 * Turns a live opaque card into a tombstone with the next revision. It needs `If-Match` equal to
 * the current ETag. The stored body is dropped, because a tombstone only reports the removal.
 */
async function deleteOpaqueCard(
  tx: PrismaClient,
  book: OpaqueBook,
  input: DeleteOpaqueCardInput,
): Promise<OpaqueWriteResult> {
  const card = await tx.carddavCard.findUnique({
    select: EXISTING_SELECT,
    where: { addressBookId_href: { addressBookId: book.id, href: input.href } },
  });
  if (!card || card.deletedAt !== null) {
    return { status: 404 };
  }
  if (card.kind !== "opaque") {
    return { reason: "kind-mismatch", status: 409 };
  }
  if (!ifMatchAccepts(input.ifMatch, card.etag)) {
    return { precondition: "if-match", status: 412 };
  }

  const { revision } = await takeNextRevision(tx, book.id);
  await tx.carddavCard.update({
    data: { deletedAt: new Date(), rawVcard: null, revision },
    where: { id: card.id },
  });
  return { revision, status: "deleted" };
}

/** The card, live or tombstone, that holds `uid` apart from `selfId`. */
async function findUidClash(
  tx: PrismaClient,
  bookId: string,
  uid: string,
  selfId: string | null,
): Promise<{ deletedAt: Date | null; id: string } | null> {
  const card = await tx.carddavCard.findUnique({
    select: { deletedAt: true, id: true },
    where: { addressBookId_uid: { addressBookId: bookId, uid } },
  });
  return card && card.id !== selfId ? card : null;
}

/**
 * Frees the UID of a tombstone so a new card can use it. `(address_book_id, uid)` is unique
 * across tombstones too, and a tombstone needs only its href and revision.
 */
async function releaseTombstoneUid(tx: PrismaClient, cardId: string): Promise<void> {
  await tx.carddavCard.update({ data: { uid: `deleted:${cardId}` }, where: { id: cardId } });
}

export type { DeleteOpaqueCardInput, OpaqueBook, OpaqueWriteResult, PutOpaqueCardInput };
export { deleteOpaqueCard, opaqueEtag, putOpaqueCard };
