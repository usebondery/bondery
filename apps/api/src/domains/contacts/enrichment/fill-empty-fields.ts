/**
 * Write rule for a background Bridge run.
 * Nobody watches that run, so it fills empty profile fields and keeps every value the user has.
 */

import type { Prisma } from "@bondery/db";
import type { SyncedWrite } from "../../../lib/sync/synced-write.js";

const PROFILE_FIELDS = [
  "firstName",
  "headline",
  "lastName",
  "location",
  "middleName",
  "timezone",
] as const;

type ProfileField = (typeof PROFILE_FIELDS)[number];

type StoredProfile = Record<ProfileField, string | null> & { hasCoordinates: boolean };

type ProfileWrite = {
  fields: Prisma.PeopleUpdateManyMutationInput;
  gisPointEwkt: string | null | undefined;
};

function isBlank(value: string | null | undefined): boolean {
  return !value?.trim();
}

/**
 * Read the profile with a row lock.
 * An edit by the user then waits for this transaction, or this read sees it. It cannot land
 * between the empty check and the write.
 */
async function lockStoredProfile(sw: SyncedWrite, personId: string): Promise<StoredProfile | null> {
  const rows = await sw.db.$queryRaw<StoredProfile[]>`
    SELECT first_name AS "firstName",
           middle_name AS "middleName",
           last_name AS "lastName",
           headline,
           location,
           timezone,
           ("gisPoint" IS NOT NULL OR latitude IS NOT NULL) AS "hasCoordinates"
    FROM people
    WHERE id = ${personId}::uuid AND user_id = ${sw.userId}::uuid
    FOR UPDATE
  `;
  return rows[0] ?? null;
}

/**
 * Keep only the parts of `write` that land in an empty field of this person.
 * Coordinates and the timezone describe the LinkedIn location, so they are dropped when the
 * person keeps their own location or their own point on the map.
 * Returns null when there is nothing to fill.
 */
async function onlyEmptyFields(
  sw: SyncedWrite,
  personId: string,
  write: ProfileWrite,
): Promise<ProfileWrite | null> {
  const stored = await lockStoredProfile(sw, personId);
  if (!stored) {
    return null;
  }

  const fillsLocation =
    Boolean(write.fields.location) && isBlank(stored.location) && !stored.hasCoordinates;
  const filled: Partial<Record<ProfileField, string>> = {};
  for (const field of PROFILE_FIELDS) {
    const value = write.fields[field];
    const describesLocation = field === "location" || field === "timezone";
    if (
      typeof value === "string" &&
      isBlank(stored[field]) &&
      (fillsLocation || !describesLocation)
    ) {
      filled[field] = value;
    }
  }

  if (Object.keys(filled).length === 0) {
    return null;
  }
  return {
    fields: { ...filled, updatedAt: new Date() },
    gisPointEwkt: fillsLocation ? write.gisPointEwkt : undefined,
  };
}

export { isBlank, onlyEmptyFields };
