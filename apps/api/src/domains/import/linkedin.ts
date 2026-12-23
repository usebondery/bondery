import type { Prisma, PrismaClient } from "@bondery/db";
import type { LinkedInImportCommitResponse } from "@bondery/schemas";
import type { SyncChange } from "@bondery/schemas/sync";
import type { BridgeRunIngestContext } from "../../lib/bridge/run-context.js";
import { canonicalHandleForPlatform } from "../../lib/contacts/canonical-handle.js";
import { lockSocialHandles } from "../../lib/contacts/social-handle-lock.js";
import { assignContactsToDefaultImportGroup } from "../../lib/import/default-groups.js";
import { internal } from "../../lib/platform/errors/http-errors.js";
import { emitSyncBatch } from "../../lib/sync/emit-change.js";
import { markBulkImportCompleted } from "../../services/import/followup.js";
import { type DomainContext, syncEmitMetaFromContext } from "../_shared/context.js";
import { domainDb } from "../_shared/domain-db.js";
import { toSyncRow } from "../_shared/prisma-helpers.js";
import { scheduleMergeRecommendationsRefresh } from "../contacts/merge-recommendations.js";

function rowChange(
  table: "people" | "people_emails" | "people_groups" | "people_socials" | "groups",
  row: object,
): SyncChange {
  const value = toSyncRow(row as Record<string, unknown>);
  return { entityId: String(value["id"]), operation: "update", table, value };
}

/**
 * One batch for the replicated rows this import wrote.
 * LinkedIn child tables (`people_linkedin`, work, education) are not in `SYNC_TABLES`.
 */
async function emitLinkedInImportSync(ctx: DomainContext, personIds: string[]): Promise<void> {
  if (personIds.length === 0) {
    return;
  }

  const db = domainDb(ctx);
  const userId = ctx.user.id;
  const [people, socials, emails, memberships] = await Promise.all([
    db.people.findMany({ where: { id: { in: personIds }, userId } }),
    db.peopleSocial.findMany({
      where: { personId: { in: personIds }, platform: "linkedin", userId },
    }),
    db.peopleEmail.findMany({ where: { personId: { in: personIds }, userId } }),
    db.peopleGroup.findMany({ where: { personId: { in: personIds }, userId } }),
  ]);
  const groupIds = [...new Set(memberships.map((row) => row.groupId))];
  const groups =
    groupIds.length === 0
      ? []
      : await db.group.findMany({ where: { id: { in: groupIds }, userId } });

  const changes: SyncChange[] = [
    ...people.map((row) => rowChange("people", row)),
    ...socials.map((row) => rowChange("people_socials", row)),
    ...emails.map((row) => rowChange("people_emails", row)),
    ...groups.map((row) => rowChange("groups", row)),
    ...memberships.map((row) => rowChange("people_groups", row)),
  ];
  await emitSyncBatch(userId, changes, syncEmitMetaFromContext(ctx), db);
}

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

type SocialDb = PrismaClient | Prisma.TransactionClient;

async function upsertPeopleSocials(
  db: SocialDb,
  userId: string,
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
    await db.peopleSocial.createMany({
      data: toCreate.map((row) => ({
        connectedAt: row.connectedAt,
        handle: row.handle,
        personId: row.personId,
        platform: row.platform,
        userId,
      })),
      skipDuplicates: true,
    });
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

async function writeLockedLinkedInImport(
  tx: Prisma.TransactionClient,
  userId: string,
  validContacts: LinkedInImportContact[],
  now: Date,
) {
  const handles = validContacts.map((contact) => contact.linkedinUsername);
  await lockSocialHandles(tx, userId, "linkedin", handles);

  const existingSocialRows = await tx.peopleSocial.findMany({
    select: { handle: true, personId: true },
    where: {
      handle: { in: handles },
      platform: "linkedin",
      userId,
    },
  });

  const personIdByHandle = new Map<string, string>();
  for (const row of existingSocialRows) {
    if (!row.handle || !row.personId) {
      continue;
    }
    personIdByHandle.set(row.handle, row.personId);
  }

  const insertContacts = validContacts.filter(
    (contact) => !personIdByHandle.has(contact.linkedinUsername),
  );
  const updateContacts = validContacts.filter((contact) =>
    personIdByHandle.has(contact.linkedinUsername),
  );

  let createdCount = 0;
  let createdPersonIds: string[] = [];

  if (insertContacts.length > 0) {
    const insertedPeople = await tx.people.createManyAndReturn({
      data: insertContacts.map((contact) => ({
        firstName: contact.firstName,
        headline: buildImportedTitle(contact.position ?? null, contact.company ?? null),
        lastInteraction: now,
        lastName: contact.lastName,
        middleName: contact.middleName,
        myself: false,
        userId,
      })),
      select: { id: true },
    });

    for (const [index, contact] of insertContacts.entries()) {
      const inserted = insertedPeople[index];
      if (inserted) {
        personIdByHandle.set(contact.linkedinUsername, inserted.id);
      }
    }

    createdCount = insertedPeople.length;
    createdPersonIds = insertedPeople.map((person) => person.id);
  }

  let changedCount = 0;

  if (updateContacts.length > 0) {
    const updateResults = await Promise.all(
      updateContacts.flatMap((contact) => {
        const personId = personIdByHandle.get(contact.linkedinUsername);
        if (!personId) {
          return [];
        }

        return [
          tx.people.updateMany({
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

    changedCount = updateResults.filter((result) => result.count > 0).length;
  }

  const socialRows = validContacts
    .map((contact) => {
      const personId = personIdByHandle.get(contact.linkedinUsername);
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

  await upsertPeopleSocials(tx, userId, socialRows);

  return {
    handleToPersonId: personIdByHandle,
    importedCount: createdCount,
    importedPersonIds: createdPersonIds,
    toInsert: insertContacts,
    toUpdate: updateContacts,
    updatedCount: changedCount,
  };
}

export async function commitLinkedInImport(
  ctx: DomainContext,
  rawImportContacts: LinkedInImportContact[],
  run?: BridgeRunIngestContext,
): Promise<LinkedInImportCommitResponse> {
  const { user, log } = ctx;
  const db = domainDb(ctx);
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

  const now = new Date();

  const { handleToPersonId, importedCount, importedPersonIds, toInsert, toUpdate, updatedCount } =
    await db.$transaction((tx) => writeLockedLinkedInImport(tx, user.id, validContacts, now), {
      timeout: 120_000,
    });

  const touchedPersonIds = [
    ...new Set(
      validContacts
        .map((contact) => handleToPersonId.get(contact.linkedinUsername))
        .filter((personId): personId is string => Boolean(personId)),
    ),
  ];

  const validContactsWithEmail = validContacts.filter((contact) => contact.email);

  if (validContactsWithEmail.length > 0) {
    const personIds = validContactsWithEmail
      .map((contact) => handleToPersonId.get(contact.linkedinUsername))
      .filter((id): id is string => Boolean(id));

    const existingEmails = await db.peopleEmail.findMany({
      select: { personId: true, value: true },
      where: { personId: { in: personIds }, userId: user.id },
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
          userId: user.id,
          value: contact.email,
        };
      })
      .filter((row): row is NonNullable<typeof row> => row !== null);

    if (emailRowsToInsert.length > 0) {
      await db.peopleEmail.createMany({
        data: emailRowsToInsert,
        skipDuplicates: true,
      });
    }
  }

  try {
    await assignContactsToDefaultImportGroup(ctx, "linkedin_import", importedPersonIds);
  } catch (groupError) {
    const message =
      groupError instanceof Error ? groupError.message : "Failed to assign imported contacts";
    throw internal("import_linkedin_failed", message);
  }

  if (importedCount + updatedCount > 0) {
    try {
      await markBulkImportCompleted(ctx);
    } catch (followupError) {
      log?.error({ err: followupError }, "[linkedin-import] Failed to mark import completed");
    }
    scheduleMergeRecommendationsRefresh(ctx);
  }

  await emitLinkedInImportSync(ctx, touchedPersonIds);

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
