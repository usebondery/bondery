/** The edit path of a device `PUT`: a three-way merge per field group (ADR 0036). */
import type { PrismaClient } from "@bondery/db";
import type { CardExtras, CardProjection } from "@bondery/vcard";
import { toPrismaJson } from "../data/prisma-json.js";
import logger from "../platform/logger.js";
import { buildDevicePatch } from "./device-patch.js";
import { applyDevicePatch, etagsOf, loadExistingRows, storeExtras } from "./device-write-shared.js";
import type {
  DeviceWriteActor,
  ParsedPersonCard,
  PutCardInput,
  PutTransactionResult,
  StoredCard,
} from "./device-write-types.js";
import { type PersonCardState, readPersonCardState } from "./fold-persons.js";
import { mergeExtras, mergeFieldGroups } from "./merge.js";
import { parseStoredExtras } from "./person-input.js";
import { ifMatchAccepts, ifNoneMatchMatches } from "./preconditions.js";
import type { LockedBook } from "./reconcile.js";
import { parseStoredProjection } from "./stored-projection.js";
import { takeNextRevision } from "./take-next-revision.js";
import { recordDeviceWrite } from "./write-guard.js";

/**
 * Without a readable base there is no three-way merge. `null` gives a 412, so the device loads the
 * current card and sends its edit again on top of it. No edit is lost.
 */
function readStoredProjection(value: unknown): CardProjection | null {
  try {
    return parseStoredProjection(value);
  } catch (error) {
    logger.warn({ err: error }, "[carddav] A stored card version is not readable");
    return null;
  }
}

/** The card version the device last saw, from its `If-Match`. Null when no version matches. */
async function findBase(
  tx: PrismaClient,
  card: StoredCard,
  current: PersonCardState,
  ifMatch: string | null,
): Promise<{ extras: CardExtras | null; projection: CardProjection } | null> {
  if (ifMatchAccepts(ifMatch, card.etag)) {
    return { extras: current.extras, projection: current.projection };
  }
  const tags = etagsOf(ifMatch).filter((tag) => tag !== "*");
  if (tags.length === 0) {
    return null;
  }
  const version = await tx.carddavCardVersion.findFirst({
    orderBy: { createdAt: "desc" },
    select: { extras: true, projection: true },
    where: { cardId: card.id, etag: { in: tags } },
  });
  if (!version) {
    return null;
  }
  const projection = readStoredProjection(version.projection);
  if (!projection) {
    return null;
  }
  return {
    // A row from before extras were kept holds null: the extras of that version are unknown.
    extras: version.extras === null ? null : parseStoredExtras(version.extras),
    projection,
  };
}

async function editPersonCard(
  tx: PrismaClient,
  target: {
    book: LockedBook;
    card: StoredCard & { personId: string };
    device: DeviceWriteActor;
    input: PutCardInput;
    parsedCard: ParsedPersonCard;
  },
): Promise<PutTransactionResult> {
  const { book, card, device, input, parsedCard } = target;
  if (ifNoneMatchMatches(input.ifNoneMatch, card.etag)) {
    return { outcome: { status: 412 } };
  }
  const current = await readPersonCardState(tx, device.userId, card.personId);
  if (!current) {
    return { outcome: { status: 412 } };
  }
  const base = await findBase(tx, card, current, input.ifMatch);
  if (!base) {
    return { outcome: { status: 412 } };
  }

  // Tag labels are outbound-only on the card. Force the device projection to Bondery's list so
  // `mergeFieldGroups` never takes the categories group from a device edit.
  parsedCard.projection.categories = current.projection.categories;

  const merge = mergeFieldGroups(base.projection, current.projection, parsedCard.projection);
  const extrasMerge = mergeExtras(base.extras, current.extras, parsedCard.extras);
  const conflicts = extrasMerge.conflict ? [...merge.conflicts, "extras"] : merge.conflicts;
  if (conflicts.length > 0) {
    logger.info({ deviceId: device.id, groups: conflicts, winner: "device" }, "carddav.conflict");
  }

  const groups = new Set(merge.take);
  if (groups.size > 0) {
    const existing = await loadExistingRows(tx, device.userId, card.personId, groups);
    await applyDevicePatch(
      device,
      tx,
      card.personId,
      buildDevicePatch({
        defaultCountry: parsedCard.defaultCountry,
        existing,
        groups,
        projection: parsedCard.projection,
      }),
    );
  }
  if (extrasMerge.take) {
    await storeExtras(tx, device.userId, card.personId, parsedCard.extras);
  }

  const next = await readPersonCardState(tx, device.userId, card.personId);
  if (!next) {
    throw new Error(`Person ${card.personId} vanished inside its own edit transaction`);
  }
  const changed = next.etag !== card.etag;
  if (changed) {
    const { revision } = await takeNextRevision(tx, book.id);
    await tx.carddavCard.update({
      data: {
        etag: next.etag,
        photoVersion: next.photoVersion,
        projection: toPrismaJson(next.projection),
        revision,
      },
      where: { id: card.id },
    });
    await tx.carddavCardVersion.createMany({
      data: [
        {
          cardId: card.id,
          etag: next.etag,
          extras: toPrismaJson(next.extras),
          projection: toPrismaJson(next.projection),
        },
      ],
      skipDuplicates: true,
    });
    await recordDeviceWrite(tx, device.id, "edit");
  }

  return {
    outcome: { status: 204 },
    photoPlan: {
      baseVersion: base.projection.photoVersion,
      currentVersion: current.projection.photoVersion,
      isNewPerson: false,
      personId: card.personId,
    },
    recordedEdit: changed,
  };
}

export { editPersonCard };
