import { generateId } from "@bondery/helpers/ids";
import type {
  EmailEntry,
  MergeConflictChoice,
  MergeConflictField,
  PhoneEntry,
} from "@bondery/schemas";
import { saveContactEmails, saveContactPhones } from "../../lib/contacts/channels.js";
import {
  normalizeEmailSet,
  normalizePhoneSet,
  resolveConflictChoice,
} from "../../lib/contacts/merge-helpers.js";
import { orIfBlank } from "../../lib/platform/blank-text.js";
import type { SyncedWrite } from "../../lib/sync/synced-write.js";

type ConflictResolutions = Partial<Record<MergeConflictField, MergeConflictChoice>>;

function normalizePhones(
  phones: Array<{
    id: string;
    prefix: string | null;
    value: string | null;
    type: string | null;
    preferred: boolean | null;
  }>,
) {
  return phones
    .map((phone) => ({
      id: phone.id,
      preferred: Boolean(phone.preferred),
      prefix: orIfBlank(phone.prefix, "+1"),
      type: orIfBlank(phone.type, "home"),
      value: (phone.value ?? "").trim(),
    }))
    .filter((phone) => phone.value.length > 0);
}

function normalizeEmails(
  emails: Array<{
    id: string;
    value: string | null;
    type: string | null;
    preferred: boolean | null;
  }>,
) {
  return emails
    .map((email) => ({
      id: email.id,
      preferred: Boolean(email.preferred),
      type: orIfBlank(email.type, "home"),
      value: (email.value ?? "").trim(),
    }))
    .filter((email) => email.value.length > 0);
}

function withNewIds<T extends { id: string }>(items: T[]): T[] {
  return items.map((item) => ({ ...item, id: generateId() }));
}

/**
 * The list that the surviving contact keeps. The rows of the other contact go with it, so their
 * copies get new ids.
 */
function resolveMergedCollection<T extends { id: string }>(
  leftItems: T[],
  rightItems: T[],
  normalize: (items: T[]) => unknown[],
  field: MergeConflictField,
  conflictResolutions: ConflictResolutions,
): T[] {
  const itemsEqual = JSON.stringify(normalize(leftItems)) === JSON.stringify(normalize(rightItems));

  if (leftItems.length === 0 && rightItems.length > 0) {
    return withNewIds(rightItems);
  }

  if (leftItems.length > 0 && rightItems.length > 0 && !itemsEqual) {
    const choice = resolveConflictChoice(conflictResolutions, field);
    return choice === "right" ? withNewIds(rightItems) : leftItems;
  }

  return leftItems;
}

export async function mergeContactPhones(
  sw: SyncedWrite,
  leftPersonId: string,
  rightPersonId: string,
  conflictResolutions: ConflictResolutions,
): Promise<void> {
  const { userId } = sw;
  const leftPhones = await sw.db.peoplePhone.findMany({
    orderBy: { sortOrder: "asc" },
    select: { id: true, preferred: true, prefix: true, type: true, value: true },
    where: { personId: leftPersonId, userId },
  });
  const rightPhones = await sw.db.peoplePhone.findMany({
    orderBy: { sortOrder: "asc" },
    select: { id: true, preferred: true, prefix: true, type: true, value: true },
    where: { personId: rightPersonId, userId },
  });

  const normalizedLeftPhones = normalizePhones(leftPhones);
  const normalizedRightPhones = normalizePhones(rightPhones);
  const mergedPhones = resolveMergedCollection(
    normalizedLeftPhones,
    normalizedRightPhones,
    normalizePhoneSet,
    "phones",
    conflictResolutions,
  );

  await saveContactPhones(sw, leftPersonId, mergedPhones as PhoneEntry[]);
}

export async function mergeContactEmails(
  sw: SyncedWrite,
  leftPersonId: string,
  rightPersonId: string,
  conflictResolutions: ConflictResolutions,
): Promise<void> {
  const { userId } = sw;
  const leftEmails = await sw.db.peopleEmail.findMany({
    orderBy: { sortOrder: "asc" },
    select: { id: true, preferred: true, type: true, value: true },
    where: { personId: leftPersonId, userId },
  });
  const rightEmails = await sw.db.peopleEmail.findMany({
    orderBy: { sortOrder: "asc" },
    select: { id: true, preferred: true, type: true, value: true },
    where: { personId: rightPersonId, userId },
  });

  const normalizedLeftEmails = normalizeEmails(leftEmails);
  const normalizedRightEmails = normalizeEmails(rightEmails);
  const mergedEmails = resolveMergedCollection(
    normalizedLeftEmails,
    normalizedRightEmails,
    normalizeEmailSet,
    "emails",
    conflictResolutions,
  );

  await saveContactEmails(sw, leftPersonId, mergedEmails as EmailEntry[]);
}
