/** The create path of a device `PUT`: a new person and its card in one transaction. */
import type { PrismaClient } from "@bondery/db";
import { generateId } from "@bondery/helpers/ids";
import { createContact } from "../../domains/contacts/create-contact.js";
import { replaceImportantDates } from "../../domains/contacts/important-dates.js";
import { toPrismaJson } from "../data/prisma-json.js";
import { buildDevicePatch } from "./device-patch.js";
import { domainContext, findUidHolder, storeExtras } from "./device-write-shared.js";
import type {
  DeviceWriteActor,
  ParsedPersonCard,
  PutTransactionResult,
  StoredCard,
} from "./device-write-types.js";
import { type PersonCardState, readPersonCardState } from "./fold-persons.js";
import type { MergedFieldGroup } from "./merge.js";
import type { LockedBook } from "./reconcile.js";
import { takeNextRevision } from "./take-next-revision.js";
import { recordDeviceWrite } from "./write-guard.js";

async function writeNewCard(
  tx: PrismaClient,
  input: {
    book: LockedBook;
    card: { existing: StoredCard | null; name: string; uid: string };
    device: DeviceWriteActor;
    personId: string;
    state: PersonCardState;
  },
): Promise<void> {
  const { book, card, device, personId, state } = input;
  const { revision } = await takeNextRevision(tx, book.id);
  const data = {
    deletedAt: null,
    etag: state.etag,
    kind: "person" as const,
    personId,
    photoVersion: state.photoVersion,
    projection: toPrismaJson(state.projection),
    rawVcard: null,
    revision,
    uid: card.uid,
  };

  let cardId: string;
  if (card.existing) {
    // A tombstone at this href is revived in place. Its old versions belong to another person.
    cardId = card.existing.id;
    await tx.carddavCardVersion.deleteMany({ where: { cardId } });
    await tx.carddavCard.update({ data, where: { id: cardId } });
  } else {
    cardId = generateId();
    await tx.carddavCard.create({
      data: { ...data, addressBookId: book.id, href: card.name, id: cardId, userId: device.userId },
    });
  }
  await tx.carddavCardVersion.createMany({
    data: [
      {
        cardId,
        etag: state.etag,
        extras: toPrismaJson(state.extras),
        projection: toPrismaJson(state.projection),
      },
    ],
    skipDuplicates: true,
  });
}

async function createPersonCard(
  tx: PrismaClient,
  book: LockedBook,
  device: DeviceWriteActor,
  card: { existing: StoredCard | null; name: string; uid: string },
  parsedCard: ParsedPersonCard,
): Promise<PutTransactionResult> {
  const holder = await findUidHolder(tx, book.id, card.uid, card.existing?.id ?? null);
  if (holder?.deletedAt === null) {
    return { outcome: { reason: "no-uid-conflict", status: 409 } };
  }

  const allGroups = new Set<MergedFieldGroup>([
    "name",
    "headline",
    "phones",
    "emails",
    "addresses",
    "websitesAndSocials",
    "dates",
    "timezone",
    "language",
  ]);
  const change = buildDevicePatch({
    defaultCountry: parsedCard.defaultCountry,
    existing: { addresses: [], dates: [], emails: [], phones: [] },
    groups: allGroups,
    projection: parsedCard.projection,
  });
  if (holder) {
    await tx.carddavCard.update({
      data: { uid: `deleted:${holder.id}` },
      where: { id: holder.id },
    });
  }

  const { firstName, ...rest } = change.patch;
  const created = await createContact(domainContext(device, tx), {
    ...rest,
    firstName: firstName ?? "",
  });
  const { personId } = created.data;
  if (change.dates && change.dates.length > 0) {
    await replaceImportantDates(domainContext(device, tx), personId, change.dates);
  }
  await storeExtras(tx, device.userId, personId, parsedCard.extras);

  const state = await readPersonCardState(tx, device.userId, personId);
  if (!state) {
    throw new Error(`Person ${personId} vanished inside its own create transaction`);
  }
  await writeNewCard(tx, { book, card, device, personId, state });
  await recordDeviceWrite(tx, device.id, "create");

  return {
    outcome: { status: 201 },
    photoPlan: { baseVersion: null, currentVersion: null, isNewPerson: true, personId },
    recordedEdit: true,
  };
}

export { createPersonCard };
