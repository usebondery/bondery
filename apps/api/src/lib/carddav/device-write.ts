/**
 * Device writes: `PUT` and `DELETE` of a card (ADR 0036, "Sync rules" and "Conflict resolution").
 *
 * Every write runs in one `withSyncedWrite` transaction under the address-book lock:
 *
 *   lock the book row -> fold the person the href names -> refuse a paused device -> check the
 *   preconditions against the fresh ETag -> change the person through the domain functions ->
 *   write the card with the next revision and a version row -> count the write -> commit.
 *
 * The person and its card therefore change together, and two writes of one user run one after
 * the other. A photo is storage I/O. It runs after the commit, through the same avatar pipeline
 * as a web upload, and the reconciler folds the new avatar version into the card.
 *
 * Functions return typed outcomes and never touch HTTP objects. The route maps them to codes.
 */
import { type PrismaClient, prisma } from "@bondery/db";
import { CARDDAV_LIMITS } from "@bondery/schemas";
import { parseDeviceCard, stripInvalidVCardChars } from "@bondery/vcard";
import { deleteContacts } from "../../domains/contacts/delete-contacts.js";
import { loadDefaultPhoneCountryForUser } from "../me/default-phone-country.js";
import { withSyncedWrite } from "../sync/synced-write.js";
import { AddressBookLockTimeoutError } from "./address-book-lock.js";
import { createPersonCard } from "./device-create.js";
import { editPersonCard } from "./device-edit.js";
import { DeviceCardValueError } from "./device-patch.js";
import { DevicePhotoError, validateDevicePhoto } from "./device-photo.js";
import { applyPhotoAfterCommit } from "./device-photo-apply.js";
import { domainContext, findCardByHref, wakeMetaOf } from "./device-write-shared.js";
import type {
  DeleteCardInput,
  DeleteOutcome,
  DeviceWriteActor,
  PutCardInput,
  PutOutcome,
  PutTransactionResult,
  StoredCard,
} from "./device-write-types.js";
import { foldPersons } from "./fold-persons.js";
import { deleteOpaqueCard, type OpaqueWriteResult, putOpaqueCard } from "./opaque-cards.js";
import { ifMatchAccepts } from "./preconditions.js";
import {
  CARDDAV_PROJECTION_VERSION,
  type LockedBook,
  lockAddressBookForWrite,
  reconcileAddressBook,
} from "./reconcile.js";
import { takeNextRevision } from "./take-next-revision.js";
import { assertDeviceMayWrite, DevicePausedError, recordDeviceWrite } from "./write-guard.js";

/** How long a write waits for the address-book lock held by another write. */
const ADDRESS_BOOK_LOCK_WAIT_MS = 10_000;
/** Transaction limits. A write waits for the lock first, then folds and writes. */
const WRITE_TRANSACTION = { maxWaitMs: 5000, timeoutMs: 45_000 } as const;
/** `Retry-After` for a write that could not take the lock in time. */
const LOCK_RETRY_AFTER_SECONDS = 5;

const CARD_SUFFIX = ".vcf";
const VCARD_BEGIN_RE = /^BEGIN:VCARD\r?\n/iu;
const PERSON_HREF_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.vcf$/iu;

/** The UID a card gets when the device sent none: the href without its suffix. */
function uidOfName(name: string): string {
  return name.endsWith(CARD_SUFFIX) ? name.slice(0, -CARD_SUFFIX.length) : name;
}

function personIdFromHref(name: string): string | null {
  return PERSON_HREF_PATTERN.test(name) ? name.slice(0, -CARD_SUFFIX.length) : null;
}

function isRebuildPending(book: LockedBook): boolean {
  return book.projectionVersion < CARDDAV_PROJECTION_VERSION || book.rebuildAfterPersonId !== null;
}

/** Parses a device card. A card with no UID takes the UID of its href (RFC 6352 requires one). */
function parseCard(text: string, name: string, defaultCountry: string | null) {
  const parsed = parseDeviceCard(text, { defaultCountry });
  if (parsed.kind === "error" && parsed.code === "missing_uid" && VCARD_BEGIN_RE.test(text)) {
    const withUid = text.replace(VCARD_BEGIN_RE, (begin) => `${begin}UID:${uidOfName(name)}\r\n`);
    return parseDeviceCard(withUid, { defaultCountry });
  }
  return parsed;
}

function opaqueOutcome(result: OpaqueWriteResult): PutOutcome {
  switch (result.status) {
    case "created":
      return { etag: result.etag, status: 201 };
    case "updated":
      return { etag: result.etag, status: 204 };
    case 412:
      return { status: 412 };
    case 409:
      return { reason: result.reason, status: 409 };
    case 507:
      return { reason: result.reason, status: 507 };
    default:
      // `deleted` and 404 belong to a delete. A put never gets them.
      return { message: "The card cannot be stored.", status: 400 };
  }
}

async function putOpaque(
  tx: PrismaClient,
  target: {
    book: LockedBook;
    device: DeviceWriteActor;
    input: PutCardInput;
    priorCard: StoredCard | null;
    uid: string;
  },
): Promise<PutTransactionResult> {
  const { book, device, input, priorCard, uid } = target;
  const result = await putOpaqueCard(tx, book, {
    body: input.text,
    href: input.name,
    ifMatch: input.ifMatch,
    ifNoneMatch: input.ifNoneMatch,
    uid,
  });
  if (result.status === "created") {
    await recordDeviceWrite(tx, device.id, "create");
  } else if (result.status === "updated" && result.revision !== priorCard?.revision) {
    // Same bytes keep the revision, so a device that re-sends its group card counts nothing.
    await recordDeviceWrite(tx, device.id, "edit");
  }
  return { outcome: opaqueOutcome(result) };
}

/** Runs the lock and guard steps shared by every write. */
async function openWrite(tx: PrismaClient, userId: string, deviceId: string): Promise<LockedBook> {
  const locked = await lockAddressBookForWrite(tx, userId, ADDRESS_BOOK_LOCK_WAIT_MS);
  if (!locked) {
    throw new Error(`User ${userId} has no address book`);
  }
  await assertDeviceMayWrite(tx, deviceId);
  return locked;
}

/** Folds the person this href names, if the user owns it. Leaves group cards alone. */
async function foldTargetPerson(
  tx: PrismaClient,
  userId: string,
  book: LockedBook,
  href: string,
): Promise<LockedBook> {
  const personId = personIdFromHref(href);
  if (!personId) {
    return book;
  }
  const revision = await foldPersons(tx, userId, book, [personId]);
  if (revision === book.revision) {
    return book;
  }
  await tx.carddavAddressBook.update({ data: { revision }, where: { id: book.id } });
  return { ...book, revision };
}

function refusalOf(error: unknown): { retryAfterSeconds: number; status: 503 } | null {
  if (error instanceof DevicePausedError) {
    return { retryAfterSeconds: error.retryAfterSeconds, status: 503 };
  }
  if (error instanceof AddressBookLockTimeoutError) {
    return { retryAfterSeconds: LOCK_RETRY_AFTER_SECONDS, status: 503 };
  }
  return null;
}

type ParsedCard = Exclude<ReturnType<typeof parseCard>, { kind: "error" }>;

/** Reads and checks the body of a `PUT`. A refused body gives the outcome to answer. */
function readPutBody(
  input: PutCardInput,
  defaultCountry: string | null,
): { card: ParsedCard } | { outcome: PutOutcome } {
  const parsed = parseCard(input.text, input.name, defaultCountry);
  if (parsed.kind === "error") {
    return {
      outcome:
        parsed.code === "extras_too_large"
          ? { reason: "max-resource-size", status: 507 }
          : { message: parsed.message, status: 400 },
    };
  }
  if (parsed.kind === "person" && parsed.photo) {
    try {
      validateDevicePhoto(parsed.photo);
    } catch (error) {
      if (error instanceof DevicePhotoError) {
        return { outcome: { status: error.status } };
      }
      throw error;
    }
  }
  return { card: parsed };
}

/** The transaction of a `PUT`: lock, fold, guard, preconditions, then create, edit or opaque. */
async function putInTransaction(
  device: DeviceWriteActor,
  input: PutCardInput,
  parsed: ParsedCard,
  defaultCountry: string | null,
): Promise<PutTransactionResult> {
  return withSyncedWrite(
    { user: { id: device.userId }, wakeMeta: wakeMetaOf(device) },
    async (sw): Promise<PutTransactionResult> => {
      const tx = sw.db;
      const book = await foldTargetPerson(
        tx,
        device.userId,
        await openWrite(tx, device.userId, device.id),
        input.name,
      );
      const existing = await findCardByHref(tx, book.id, input.name);
      const live = existing && existing.deletedAt === null ? existing : null;

      if (parsed.kind === "opaque") {
        return putOpaque(tx, { book, device, input, priorCard: existing, uid: parsed.uid });
      }
      if (live?.kind === "opaque") {
        return { outcome: { reason: "kind-mismatch", status: 409 } };
      }

      const parsedCard = {
        defaultCountry,
        extras: parsed.extras,
        photo: parsed.photo,
        projection: parsed.projection,
      };
      if (!live) {
        if (input.ifMatch !== null && isRebuildPending(book)) {
          return { outcome: { retryAfterSeconds: LOCK_RETRY_AFTER_SECONDS, status: 503 } };
        }
        // A missing card and a card that Bondery deleted both refuse `If-Match`: the device
        // fetches again and drops its copy.
        if (input.ifMatch !== null) {
          return { outcome: { status: 412 } };
        }
        const card = { existing, name: input.name, uid: parsed.uid };
        return createPersonCard(tx, book, device, card, parsedCard);
      }
      if (!live.personId) {
        throw new Error(`Person card ${live.id} has no person`);
      }
      const card = { ...live, personId: live.personId };
      return editPersonCard(tx, { book, card, device, input, parsedCard });
    },
    WRITE_TRANSACTION,
  );
}

/**
 * `PUT` of a card. Creates a person, edits one or stores a group card.
 *
 * @throws DomainError For a value the contact domain refuses. The route answers 400.
 */
async function putCard(device: DeviceWriteActor, input: PutCardInput): Promise<PutOutcome> {
  const { userId } = device;
  const sanitized = { ...input, text: stripInvalidVCardChars(input.text) };
  const defaultCountry = await loadDefaultPhoneCountryForUser(prisma, userId);
  const body = readPutBody(sanitized, defaultCountry);
  if ("outcome" in body) {
    return body.outcome;
  }
  const parsed = body.card;

  await reconcileAddressBook(userId, { maxPersons: CARDDAV_LIMITS.reconcileChunkSize });

  let result: PutTransactionResult;
  try {
    result = await putInTransaction(device, sanitized, parsed, defaultCountry);
  } catch (error) {
    const refusal = refusalOf(error);
    if (refusal) {
      return refusal;
    }
    if (error instanceof DeviceCardValueError) {
      return { message: error.message, status: 400 };
    }
    throw error;
  }

  if (result.photoPlan && parsed.kind === "person") {
    const changed = await applyPhotoAfterCommit(device, result.photoPlan, parsed.photo);
    if (changed) {
      if (!result.recordedEdit) {
        // A photo-only change moves the projection too, so the guard counts it.
        await recordDeviceWrite(prisma, device.id, "edit");
      }
      // Fold the new avatar version into the card, so the device's next fetch is current.
      await reconcileAddressBook(userId, { maxPersons: CARDDAV_LIMITS.reconcileChunkSize });
    }
  }
  return result.outcome;
}

async function deleteOpaque(
  tx: PrismaClient,
  book: LockedBook,
  device: DeviceWriteActor,
  input: DeleteCardInput,
): Promise<DeleteOutcome> {
  const result = await deleteOpaqueCard(tx, book, { href: input.name, ifMatch: input.ifMatch });
  switch (result.status) {
    case "deleted":
      await recordDeviceWrite(tx, device.id, "delete");
      return { status: 204 };
    case 412:
      return { status: 412 };
    case 409:
      return { reason: "kind-mismatch", status: 409 };
    default:
      return { status: 404 };
  }
}

/**
 * `DELETE` of a card. A person card needs `If-Match` equal to the current ETag, so a device
 * cannot erase an edit it never saw. It deletes the person with notes and history, as the web
 * app does, and leaves a tombstone.
 */
async function deleteCard(
  device: DeviceWriteActor,
  input: DeleteCardInput,
): Promise<DeleteOutcome> {
  const { userId } = device;
  await reconcileAddressBook(userId, { maxPersons: CARDDAV_LIMITS.reconcileChunkSize });

  try {
    return await withSyncedWrite(
      { user: { id: userId }, wakeMeta: wakeMetaOf(device) },
      async (sw): Promise<DeleteOutcome> => {
        const tx = sw.db;
        const book = await foldTargetPerson(
          tx,
          userId,
          await openWrite(tx, userId, device.id),
          input.name,
        );
        const card = await findCardByHref(tx, book.id, input.name);
        if (!card || card.deletedAt !== null) {
          if (input.ifMatch !== null && isRebuildPending(book)) {
            return { retryAfterSeconds: LOCK_RETRY_AFTER_SECONDS, status: 503 };
          }
          return { status: 404 };
        }
        if (card.kind === "opaque") {
          return deleteOpaque(tx, book, device, input);
        }
        if (!(card.personId && ifMatchAccepts(input.ifMatch, card.etag))) {
          return { status: 412 };
        }

        const { revision } = await takeNextRevision(tx, book.id);
        await tx.carddavCard.update({
          data: { deletedAt: new Date(), revision },
          where: { id: card.id },
        });
        await recordDeviceWrite(tx, device.id, "delete");
        // Last: it queues the avatar file removal for after the commit.
        await deleteContacts(domainContext(device, tx), [card.personId]);
        return { status: 204 };
      },
      WRITE_TRANSACTION,
    );
  } catch (error) {
    const refusal = refusalOf(error);
    if (refusal) {
      return refusal;
    }
    throw error;
  }
}

export type {
  DeleteCardInput,
  DeleteOutcome,
  DeviceWriteActor,
  PutCardInput,
  PutOutcome,
} from "./device-write-types.js";
export { deleteCard, putCard };
