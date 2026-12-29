import type { Prisma } from "@bondery/db";
import { generateId } from "@bondery/helpers/ids";
import type { MergeConflictChoice, MergeConflictField } from "@bondery/schemas";
import {
  getContactAvatarStoragePath,
  setContactHasAvatarSynced,
} from "../../lib/contacts/avatar-storage.js";
import {
  areValuesEquivalent,
  hasMeaningfulValue,
  MERGEABLE_SOCIAL_FIELDS,
  normalizeImportantDateSet,
  resolveConflictChoice,
} from "../../lib/contacts/merge-helpers.js";
import { AVATARS_BUCKET, copyStorageObject } from "../../lib/storage/get-storage.js";
import type { SyncedWrite } from "../../lib/sync/synced-write.js";

type ConflictResolutions = Partial<Record<MergeConflictField, MergeConflictChoice>>;

type ImportantDateRow = {
  type: string;
  date: Date;
  note: string | null;
  notifyDaysBefore: number | null;
};

function resolveMergedImportantDates(
  leftDates: ImportantDateRow[],
  rightDates: ImportantDateRow[],
  conflictResolutions: ConflictResolutions,
) {
  const toComparable = (dates: ImportantDateRow[]) =>
    normalizeImportantDateSet(
      dates.map((event) => ({
        date: event.date.toISOString().slice(0, 10),
        note: event.note,
        notify_days_before: event.notifyDaysBefore,
        type: event.type,
      })),
    );

  const importantDatesEqual =
    JSON.stringify(toComparable(leftDates)) === JSON.stringify(toComparable(rightDates));

  if (leftDates.length === 0 && rightDates.length > 0) {
    return rightDates;
  }

  if (leftDates.length > 0 && rightDates.length > 0 && !importantDatesEqual) {
    const choice = resolveConflictChoice(conflictResolutions, "importantDates");
    return choice === "right" ? rightDates : leftDates;
  }

  return leftDates;
}

export async function mergeContactSocials(
  sw: SyncedWrite,
  leftPersonId: string,
  rightPersonId: string,
  conflictResolutions: ConflictResolutions,
): Promise<void> {
  const socialRows = await sw.db.peopleSocial.findMany({
    select: {
      connectedAt: true,
      handle: true,
      id: true,
      personId: true,
      platform: true,
    },
    where: { personId: { in: [leftPersonId, rightPersonId] }, userId: sw.userId },
  });

  const leftSocialByPlatform = new Map(
    socialRows.filter((row) => row.personId === leftPersonId).map((row) => [row.platform, row]),
  );

  const rightSocialByPlatform = new Map(
    socialRows.filter((row) => row.personId === rightPersonId).map((row) => [row.platform, row]),
  );

  for (const [field, platform] of Object.entries(MERGEABLE_SOCIAL_FIELDS)) {
    const leftSocial = leftSocialByPlatform.get(platform);
    const rightSocial = rightSocialByPlatform.get(platform);

    if (!rightSocial || !hasMeaningfulValue(rightSocial.handle)) {
      continue;
    }

    if (!leftSocial) {
      const id = generateId();
      await sw.db.peopleSocial.create({
        data: {
          connectedAt: rightSocial.connectedAt,
          handle: rightSocial.handle,
          id,
          personId: leftPersonId,
          platform,
          userId: sw.userId,
        },
      });
      sw.touch("people_socials", [id]);
      continue;
    }

    if (areValuesEquivalent(leftSocial.handle, rightSocial.handle)) {
      continue;
    }

    if (resolveConflictChoice(conflictResolutions, field as MergeConflictField) !== "right") {
      continue;
    }

    await sw.db.peopleSocial.update({
      data: {
        connectedAt: rightSocial.connectedAt,
        handle: rightSocial.handle,
        updatedAt: new Date(),
      },
      where: { id: leftSocial.id, userId: sw.userId },
    });
    sw.touch("people_socials", [leftSocial.id]);
  }
}

export async function mergeContactGroupMemberships(
  sw: SyncedWrite,
  leftPersonId: string,
  rightPersonId: string,
): Promise<void> {
  const memberships = await sw.db.peopleGroup.findMany({
    select: { groupId: true, personId: true },
    where: { personId: { in: [leftPersonId, rightPersonId] }, userId: sw.userId },
  });
  const leftGroupIds = new Set(
    memberships.filter((row) => row.personId === leftPersonId).map((row) => row.groupId),
  );
  const rows = memberships
    .filter((row) => row.personId === rightPersonId && !leftGroupIds.has(row.groupId))
    .map((row) => ({
      groupId: row.groupId,
      id: generateId(),
      personId: leftPersonId,
      userId: sw.userId,
    }));

  if (rows.length === 0) {
    return;
  }

  await sw.db.peopleGroup.createMany({ data: rows, skipDuplicates: true });
  sw.touch(
    "people_groups",
    rows.map((row) => row.id),
  );
}

export async function mergeContactInteractionParticipants(
  sw: SyncedWrite,
  leftPersonId: string,
  rightPersonId: string,
): Promise<void> {
  const rightParticipants = await sw.db.interactionParticipant.findMany({
    select: { interactionId: true },
    where: { personId: rightPersonId },
  });

  if (rightParticipants.length === 0) {
    return;
  }

  await sw.db.interactionParticipant.createMany({
    data: rightParticipants.map((participant) => ({
      interactionId: participant.interactionId,
      personId: leftPersonId,
    })),
    skipDuplicates: true,
  });
}

export async function mergeContactImportantDates(
  sw: SyncedWrite,
  leftPersonId: string,
  rightPersonId: string,
  conflictResolutions: ConflictResolutions,
): Promise<void> {
  const select = { date: true, note: true, notifyDaysBefore: true, type: true } as const;
  const leftImportantDates = await sw.db.peopleImportantDate.findMany({
    orderBy: { createdAt: "asc" },
    select: { ...select, id: true },
    where: { personId: leftPersonId, userId: sw.userId },
  });
  const rightImportantDates = await sw.db.peopleImportantDate.findMany({
    orderBy: { createdAt: "asc" },
    select,
    where: { personId: rightPersonId, userId: sw.userId },
  });

  const mergedImportantDates = resolveMergedImportantDates(
    leftImportantDates,
    rightImportantDates,
    conflictResolutions,
  );

  await sw.db.peopleImportantDate.deleteMany({
    where: { personId: leftPersonId, userId: sw.userId },
  });
  sw.remove(
    "people_important_dates",
    leftImportantDates.map((row) => row.id),
  );

  if (mergedImportantDates.length === 0) {
    return;
  }

  const rows = mergedImportantDates.map((event) => ({
    date: event.date,
    id: generateId(),
    note: event.note,
    notifyDaysBefore: event.notifyDaysBefore,
    personId: leftPersonId,
    type: event.type,
    userId: sw.userId,
  }));
  await sw.db.peopleImportantDate.createMany({ data: rows });
  sw.touch(
    "people_important_dates",
    rows.map((row) => row.id),
  );
}

/**
 * Move the right contact's relationships to the left one. A relation of the contact with itself
 * and a relation that the left contact already has are dropped here: after one failed insert,
 * Postgres refuses every later statement of the transaction.
 */
export async function mergeContactRelationships(
  sw: SyncedWrite,
  leftPersonId: string,
  rightPersonId: string,
): Promise<void> {
  const mergedIds = [leftPersonId, rightPersonId];
  const relationships = await sw.db.peopleRelationship.findMany({
    select: { relationshipType: true, sourcePersonId: true, targetPersonId: true },
    where: {
      OR: [{ sourcePersonId: { in: mergedIds } }, { targetPersonId: { in: mergedIds } }],
      userId: sw.userId,
    },
  });

  const keyOf = (row: (typeof relationships)[number]) =>
    `${row.sourcePersonId}|${row.targetPersonId}|${row.relationshipType}`;
  const movesFromRight = (row: (typeof relationships)[number]) =>
    row.sourcePersonId === rightPersonId || row.targetPersonId === rightPersonId;
  const toLeft = (personId: string) => (personId === rightPersonId ? leftPersonId : personId);

  const seen = new Set(relationships.filter((row) => !movesFromRight(row)).map(keyOf));
  const rows: Prisma.PeopleRelationshipCreateManyInput[] = [];
  for (const relationship of relationships) {
    if (!movesFromRight(relationship)) {
      continue;
    }
    const moved = {
      relationshipType: relationship.relationshipType,
      sourcePersonId: toLeft(relationship.sourcePersonId),
      targetPersonId: toLeft(relationship.targetPersonId),
    };
    if (moved.sourcePersonId === moved.targetPersonId || seen.has(keyOf(moved))) {
      continue;
    }
    seen.add(keyOf(moved));
    rows.push({ ...moved, userId: sw.userId });
  }

  if (rows.length === 0) {
    return;
  }

  await sw.db.peopleRelationship.createMany({ data: rows, skipDuplicates: true });
}

/**
 * Copy the right contact's photo over the left one when the user chose it. Call it before the
 * first database write of the merge, so a storage failure leaves both contacts as they were.
 */
export async function copyMergedAvatarFile(input: {
  conflictResolutions: ConflictResolutions;
  leftPersonId: string;
  rightPersonId: string;
  userId: string;
}): Promise<void> {
  const { conflictResolutions, leftPersonId, rightPersonId, userId } = input;
  if (resolveConflictChoice(conflictResolutions, "avatar") !== "right") {
    return;
  }

  await copyStorageObject(
    AVATARS_BUCKET,
    getContactAvatarStoragePath(userId, rightPersonId),
    getContactAvatarStoragePath(userId, leftPersonId),
    "image/jpeg",
  );
}

/** Set the avatar flag of the surviving contact from the contact whose photo was chosen. */
export async function mergeContactAvatarFlag(
  sw: SyncedWrite,
  input: {
    conflictResolutions: ConflictResolutions;
    leftHasAvatar: boolean;
    leftPersonId: string;
    rightHasAvatar: boolean;
  },
): Promise<void> {
  const { conflictResolutions, leftHasAvatar, leftPersonId, rightHasAvatar } = input;
  const choice = resolveConflictChoice(conflictResolutions, "avatar");
  const survivorHasAvatar = choice === "right" ? rightHasAvatar : leftHasAvatar;

  await setContactHasAvatarSynced(sw, leftPersonId, survivorHasAvatar);
}
