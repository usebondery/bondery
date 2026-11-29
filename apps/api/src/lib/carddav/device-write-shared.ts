/** Helpers that the create, edit, delete and opaque paths of a device write share. */
import type { Prisma, PrismaClient } from "@bondery/db";
import type { CardExtras } from "@bondery/vcard";
import { replaceImportantDates } from "../../domains/contacts/important-dates.js";
import { updateContact } from "../../domains/contacts/update-contact.js";
import { attachContactAddresses } from "../contacts/addresses.js";
import type { DevicePatch, ExistingDate } from "./device-patch.js";
import type { DeviceWriteActor, StoredCard } from "./device-write-types.js";
import type { MergedFieldGroup } from "./merge.js";

const ETAG_SEPARATOR = ",";

function etagsOf(header: string | null): string[] {
  return header === null
    ? []
    : header
        .split(ETAG_SEPARATOR)
        .map((tag) => tag.trim())
        .filter(Boolean);
}

function isEmptyExtras(extras: CardExtras): boolean {
  return extras.properties.length === 0 && !extras.namePrefix && !extras.nameSuffix;
}

async function storeExtras(
  tx: PrismaClient,
  userId: string,
  personId: string,
  extras: CardExtras,
): Promise<void> {
  if (isEmptyExtras(extras)) {
    await tx.peopleVcardExtras.deleteMany({ where: { personId, userId } });
    return;
  }
  const properties = extras as unknown as Prisma.InputJsonValue;
  await tx.peopleVcardExtras.upsert({
    create: { personId, properties, userId },
    update: { properties },
    where: { personId },
  });
}

/** Takes the next address-book revision. The increment runs in the database. */
async function takeNextRevision(tx: PrismaClient, bookId: string): Promise<bigint> {
  const book = await tx.carddavAddressBook.update({
    data: { revision: { increment: 1 } },
    select: { revision: true },
    where: { id: bookId },
  });
  return book.revision;
}

async function findCardByHref(
  tx: PrismaClient,
  bookId: string,
  href: string,
): Promise<StoredCard | null> {
  return tx.carddavCard.findUnique({
    select: {
      deletedAt: true,
      etag: true,
      id: true,
      kind: true,
      personId: true,
      revision: true,
      uid: true,
    },
    where: { addressBookId_href: { addressBookId: bookId, href } },
  });
}

/**
 * The card, live or tombstone, that already holds `uid`. `(address_book_id, uid)` is unique
 * across tombstones, so a tombstone must release its UID before a new card can take it.
 */
async function findUidHolder(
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

function wakeMetaOf(device: DeviceWriteActor) {
  return { sourceDeviceId: `carddav:${device.id}` };
}

function domainContext(device: DeviceWriteActor, db: PrismaClient) {
  return { db, user: { email: device.email, id: device.userId }, wakeMeta: wakeMetaOf(device) };
}

async function loadExistingRows(
  tx: PrismaClient,
  userId: string,
  personId: string,
  groups: ReadonlySet<MergedFieldGroup>,
) {
  const [withAddresses] = groups.has("addresses")
    ? await attachContactAddresses(tx, userId, [{ hasAvatar: false, id: personId }])
    : [];
  const dates: ExistingDate[] = groups.has("dates")
    ? (
        await tx.peopleImportantDate.findMany({
          select: { date: true, id: true, note: true, notifyDaysBefore: true, type: true },
          where: { personId, userId },
        })
      ).map((row) => ({
        date: row.date.toISOString().slice(0, 10),
        id: row.id,
        note: row.note,
        notifyDaysBefore: row.notifyDaysBefore,
        type: row.type,
      }))
    : [];
  return { addresses: withAddresses?.addresses ?? [], dates };
}

/** Applies a device patch through the domain functions, on the transaction client. */
async function applyDevicePatch(
  device: DeviceWriteActor,
  tx: PrismaClient,
  personId: string,
  change: DevicePatch,
): Promise<void> {
  const ctx = domainContext(device, tx);
  if (Object.keys(change.patch).length > 0) {
    await updateContact(ctx, { patch: change.patch, personId });
  }
  if (change.dates) {
    await replaceImportantDates(ctx, personId, change.dates);
  }
}

export {
  applyDevicePatch,
  domainContext,
  etagsOf,
  findCardByHref,
  findUidHolder,
  isEmptyExtras,
  loadExistingRows,
  storeExtras,
  takeNextRevision,
  wakeMetaOf,
};
