import type { LinkedInImportCommitResponse } from "@bondery/schemas";
import type { BridgeRunIngestContext } from "../../lib/bridge/run-context.js";
import { canonicalHandleForPlatform } from "../../lib/contacts/canonical-handle.js";
import { lockSocialHandles } from "../../lib/contacts/social-handle-lock.js";
import { assignContactsToDefaultImportGroup } from "../../lib/import/default-groups.js";
import { internal } from "../../lib/platform/errors/http-errors.js";
import { type SyncedWrite, withSyncedWrite } from "../../lib/sync/synced-write.js";
import { markBulkImportCompleted } from "../../services/import/followup.js";
import type { DomainContext } from "../_shared/context.js";
import { onlyEmptyFields } from "../contacts/enrichment/fill-empty-fields.js";
import { scheduleMergeRecommendationsRefresh } from "../contacts/merge-recommendations.js";

function buildImportedTitle(position: string | null, company: string | null): string | null {
  const normalizedPosition = typeof position === "string" ? position.trim() : "";
  const normalizedCompany = typeof company === "string" ? company.trim() : "";
  if (normalizedPosition && normalizedCompany) {
    return `${normalizedPosition} @${normalizedCompany}`;
  }
  if (normalizedPosition) {
    return normalizedPosition;
  }
  if (normalizedCompany) {
    return `@${normalizedCompany}`;
  }
  return null;
}

/** Create or update one social row per person and platform. Every touched id is recorded. */
async function upsertPeopleSocials(
  sw: SyncedWrite,
  rows: Array<{
    personId: string;
    platform: string;
    handle: string;
    connectedAt: Date | null;
  }>,
): Promise<void> {
  if (rows.length === 0) {
    return;
  }
  const { db, userId } = sw;

  const existing = await db.peopleSocial.findMany({
    select: { id: true, personId: true, platform: true },
    where: {
      OR: rows.map((row) => ({ personId: row.personId, platform: row.platform })),
      userId,
    },
  });

  const existingByKey = new Map(existing.map((row) => [`${row.personId}:${row.platform}`, row.id]));

  const toCreate = rows.filter((row) => !existingByKey.has(`${row.personId}:${row.platform}`));
  const toUpdate = rows.filter((row) => existingByKey.has(`${row.personId}:${row.platform}`));

  if (toCreate.length > 0) {
    const created = await db.peopleSocial.createManyAndReturn({
      data: toCreate.map((row) => ({
        connectedAt: row.connectedAt,
        handle: row.handle,
        personId: row.personId,
        platform: row.platform,
        userId,
      })),
      select: { id: true },
      skipDuplicates: true,
    });
    sw.touch(
      "people_socials",
      created.map((row) => row.id),
    );
  }

  await Promise.all(
    toUpdate.map((row) =>
      db.peopleSocial.updateMany({
        data: {
          connectedAt: row.connectedAt,
          handle: row.handle,
        },
        where: {
          personId: row.personId,
          platform: row.platform,
          userId,
        },
      }),
    ),
  );
  sw.touch("people_socials", existingByKey.values());
}

type LinkedInImportContact = {
  isValid: boolean;
  linkedinUsername: string;
  firstName: string;
  middleName?: string | null;
  lastName?: string | null;
  position?: string | null;
  company?: string | null;
  email?: string | null;
  connectedAt?: string | null;
};

const LINKEDIN_IMPORT_TRANSACTION_TIMEOUT_MS = 120_000;

/**
 * Fill the empty name and headline fields of people a Bridge run found again.
 * Returns the ids of the people it changed.
 */
async function fillKnownPeople(
  sw: SyncedWrite,
  contacts: LinkedInImportContact[],
  handleToPersonId: Map<string, string>,
): Promise<string[]> {
  const changed = await Promise.all(
    contacts.map(async (contact) => {
      const personId = handleToPersonId.get(contact.linkedinUsername);
      if (!personId) {
        return [];
      }
      const write = await onlyEmptyFields(sw, personId, {
        fields: {
          firstName: contact.firstName,
          headline: buildImportedTitle(contact.position ?? null, contact.company ?? null),
          lastName: contact.lastName,
          middleName: contact.middleName,
        },
        gisPointEwkt: undefined,
      });
      if (!write) {
        return [];
      }
      await sw.db.people.updateMany({
        data: write.fields,
        where: { id: personId, userId: sw.userId },
      });
      return [personId];
    }),
  );
  return changed.flat();
}

/**
 * Insert new people, update known ones, and upsert socials and emails. Records every row.
 * With `keepUserFields`, a known person keeps each name and headline that is not empty.
 */
async function writeLinkedInImport(
  sw: SyncedWrite,
  validContacts: LinkedInImportContact[],
  options: { keepUserFields: boolean },
): Promise<{
  handleToPersonId: Map<string, string>;
  importedCount: number;
  toInsert: LinkedInImportContact[];
  toUpdate: LinkedInImportContact[];
  updatedCount: number;
}> {
  const { db, userId } = sw;
  const handles = validContacts.map((contact) => contact.linkedinUsername);
  await lockSocialHandles(db, userId, "linkedin", handles);

  const existingSocialRows = await db.peopleSocial.findMany({
    select: { handle: true, personId: true },
    where: {
      handle: { in: handles },
      platform: "linkedin",
      userId,
    },
  });

  const handleToPersonId = new Map<string, string>();
  for (const row of existingSocialRows) {
    if (!row.handle || !row.personId) {
      continue;
    }
    handleToPersonId.set(row.handle, row.personId);
  }

  const toInsert = validContacts.filter(
    (contact) => !handleToPersonId.has(contact.linkedinUsername),
  );
  const toUpdate = validContacts.filter((contact) =>
    handleToPersonId.has(contact.linkedinUsername),
  );

  let importedCount = 0;
  const importedPersonIds: string[] = [];

  if (toInsert.length > 0) {
    const insertedPeople = await db.people.createManyAndReturn({
      data: toInsert.map((contact) => ({
        firstName: contact.firstName,
        headline: buildImportedTitle(contact.position ?? null, contact.company ?? null),
        lastName: contact.lastName,
        middleName: contact.middleName,
        myself: false,
        userId,
      })),
      select: { id: true },
    });

    for (const [index, contact] of toInsert.entries()) {
      const inserted = insertedPeople[index];
      if (inserted) {
        handleToPersonId.set(contact.linkedinUsername, inserted.id);
      }
    }

    importedCount = insertedPeople.length;
    importedPersonIds.push(...insertedPeople.map((person) => person.id));
    sw.touch("people", importedPersonIds);
  }

  let updatedCount = 0;

  if (toUpdate.length > 0 && options.keepUserFields) {
    // Every known person counts: the social row below is written for each of them.
    updatedCount = toUpdate.length;
    sw.touch("people", await fillKnownPeople(sw, toUpdate, handleToPersonId));
  } else if (toUpdate.length > 0) {
    const updateResults = await Promise.all(
      toUpdate.flatMap((contact) => {
        const personId = handleToPersonId.get(contact.linkedinUsername);
        if (!personId) {
          return [];
        }

        return [
          db.people.updateMany({
            data: {
              firstName: contact.firstName,
              headline: buildImportedTitle(contact.position ?? null, contact.company ?? null),
              lastName: contact.lastName,
              middleName: contact.middleName,
            },
            where: { id: personId, userId },
          }),
        ];
      }),
    );

    updatedCount = updateResults.filter((result) => result.count > 0).length;
    sw.touch(
      "people",
      toUpdate.flatMap((contact) => handleToPersonId.get(contact.linkedinUsername) ?? []),
    );
  }

  const socialRows = validContacts
    .map((contact) => {
      const personId = handleToPersonId.get(contact.linkedinUsername);
      if (!personId) {
        return null;
      }

      return {
        connectedAt: contact.connectedAt ? new Date(contact.connectedAt) : null,
        handle: contact.linkedinUsername,
        personId,
        platform: "linkedin",
      };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null);

  await upsertPeopleSocials(sw, socialRows);

  const validContactsWithEmail = validContacts.filter((contact) => contact.email);

  if (validContactsWithEmail.length > 0) {
    const personIds = validContactsWithEmail
      .map((contact) => handleToPersonId.get(contact.linkedinUsername))
      .filter((id): id is string => Boolean(id));

    const existingEmails = await db.peopleEmail.findMany({
      select: { personId: true, value: true },
      where: { personId: { in: personIds }, userId },
    });

    const existingEmailsByPerson = new Map<string, string[]>();
    for (const row of existingEmails) {
      const list = existingEmailsByPerson.get(row.personId) ?? [];
      list.push(row.value.trim().toLowerCase());
      existingEmailsByPerson.set(row.personId, list);
    }

    const emailRowsToInsert = validContactsWithEmail
      .map((contact) => {
        const personId = handleToPersonId.get(contact.linkedinUsername);
        if (!personId || !contact.email) {
          return null;
        }

        const existing = existingEmailsByPerson.get(personId) ?? [];
        if (existing.includes(contact.email.trim().toLowerCase())) {
          return null;
        }

        return {
          personId,
          preferred: existing.length === 0,
          sortOrder: existing.length,
          type: "work",
          userId,
          value: contact.email,
        };
      })
      .filter((row): row is NonNullable<typeof row> => row !== null);

    if (emailRowsToInsert.length > 0) {
      const createdEmails = await db.peopleEmail.createManyAndReturn({
        data: emailRowsToInsert,
        select: { id: true },
        skipDuplicates: true,
      });
      sw.touch(
        "people_emails",
        createdEmails.map((row) => row.id),
      );
    }
  }

  await assignContactsToDefaultImportGroup(sw, "linkedin_import", importedPersonIds);

  return { handleToPersonId, importedCount, toInsert, toUpdate, updatedCount };
}

/**
 * Import LinkedIn connections.
 * Without `run` the user uploaded the file, so its names and headlines replace the stored ones.
 * With `run` it is a background Bridge import, which fills only the fields that are empty.
 */
export async function commitLinkedInImport(
  ctx: DomainContext,
  rawImportContacts: LinkedInImportContact[],
  run?: BridgeRunIngestContext,
): Promise<LinkedInImportCommitResponse> {
  const { log } = ctx;
  const rawContacts = rawImportContacts;

  const seenHandles = new Set<string>();
  const validContacts = rawContacts.flatMap((contact) => {
    if (!contact.isValid || !contact.linkedinUsername) {
      return [];
    }
    const handle = canonicalHandleForPlatform("linkedin", contact.linkedinUsername);
    if (!handle || seenHandles.has(handle)) {
      return [];
    }
    seenHandles.add(handle);
    return [{ ...contact, linkedinUsername: handle }];
  });

  const skippedCount = rawContacts.length - validContacts.length;

  if (validContacts.length === 0) {
    return {
      importedCount: 0,
      skippedCount,
      updatedCount: 0,
    } satisfies LinkedInImportCommitResponse;
  }

  let counts: {
    handleToPersonId: Map<string, string>;
    importedCount: number;
    toInsert: LinkedInImportContact[];
    toUpdate: LinkedInImportContact[];
    updatedCount: number;
  };
  try {
    counts = await withSyncedWrite(
      ctx,
      (sw) => writeLinkedInImport(sw, validContacts, { keepUserFields: Boolean(run) }),
      { timeoutMs: LINKEDIN_IMPORT_TRANSACTION_TIMEOUT_MS },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to import contacts";
    throw internal("import_linkedin_failed", message);
  }
  const { handleToPersonId, importedCount, toInsert, toUpdate, updatedCount } = counts;

  if (importedCount + updatedCount > 0) {
    try {
      await markBulkImportCompleted(ctx);
    } catch (followupError) {
      log?.error({ err: followupError }, "[linkedin-import] Failed to mark import completed");
    }
    scheduleMergeRecommendationsRefresh(ctx);
  }

  if (run) {
    const createdHandles = new Set(toInsert.map((contact) => contact.linkedinUsername));
    const items = [...toInsert, ...toUpdate].map((contact) => {
      const handle = contact.linkedinUsername;
      const personId = handleToPersonId.get(handle) ?? null;
      let outcome: "created" | "existed" | "failed" = "existed";
      if (!personId) {
        outcome = "failed";
      } else if (createdHandles.has(handle)) {
        outcome = "created";
      }
      return { handle, outcome, personId };
    });
    await run.recordItems(items);
  }

  return {
    importedCount,
    skippedCount,
    updatedCount,
  };
}
