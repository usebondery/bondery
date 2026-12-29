import type { Prisma, PrismaClient } from "@bondery/db";
import type {
  MergeConflictChoice,
  MergeConflictField,
  MergeContactsResponse,
} from "@bondery/schemas";
import { discardContactAvatarFiles } from "../../lib/contacts/avatar-storage.js";
import { loadEnrichedContact } from "../../lib/contacts/enrichment.js";
import {
  areValuesEquivalent,
  hasMeaningfulValue,
  MERGEABLE_FIELDS,
  MERGEABLE_SCALAR_FIELDS,
  resolveConflictChoice,
} from "../../lib/contacts/merge-helpers.js";
import { lookupMergePeople } from "../../lib/contacts/merge-people-lookup.js";
import { internal } from "../../lib/platform/errors/http-errors.js";
import { type SyncedWrite, withSyncedWriteResult } from "../../lib/sync/synced-write.js";
import { awaitOrRunAfterCommit, runAfterCommit } from "../_shared/after-commit.js";
import { type DomainContext, DomainError } from "../_shared/context.js";
import { domainDb } from "../_shared/domain-db.js";
import { toSyncRow } from "../_shared/prisma-helpers.js";
import { captureCurrentSyncTxid } from "../_shared/with-txid.js";
import { mergeContactEmails, mergeContactPhones } from "./merge-channels.js";
import { scheduleMergeRecommendationsRefresh } from "./merge-recommendations.js";
import {
  copyMergedAvatarFile,
  mergeContactAvatarFlag,
  mergeContactGroupMemberships,
  mergeContactImportantDates,
  mergeContactInteractionParticipants,
  mergeContactRelationships,
  mergeContactSocials,
} from "./merge-related-data.js";

interface MergeContactsInput {
  conflictResolutions?: Partial<Record<MergeConflictField, MergeConflictChoice>>;
  leftPersonId: string;
  rightPersonId: string;
}

type MergeResolutions = NonNullable<MergeContactsInput["conflictResolutions"]>;

type MergePerson = Awaited<ReturnType<PrismaClient["people"]["findMany"]>>[number];

async function readMergePeople(
  db: PrismaClient,
  userId: string,
  leftPersonId: string,
  rightPersonId: string,
) {
  const peopleRows = await db.people.findMany({
    where: { id: { in: [leftPersonId, rightPersonId] }, userId },
  });
  const mergePeople = lookupMergePeople(peopleRows, leftPersonId, rightPersonId);
  if (mergePeople.status === "not_found") {
    throw new DomainError("One or both contacts were not found", 404, "contact_not_found");
  }
  return mergePeople;
}

/** The values that the left contact takes over from the right one. */
function resolveScalarUpdates(
  leftPerson: MergePerson,
  rightPerson: MergePerson,
  conflictResolutions: MergeResolutions,
) {
  const leftPersonSync = toSyncRow(leftPerson as unknown as Record<string, unknown>);
  const rightPersonSync = toSyncRow(rightPerson as unknown as Record<string, unknown>);

  const scalarUpdates: Prisma.PeopleUncheckedUpdateManyInput = {};
  let gisPointEwkt: string | null | undefined;

  for (const [field, dbColumn] of Object.entries(MERGEABLE_SCALAR_FIELDS)) {
    const mergeField = field as MergeConflictField;
    const leftValue = leftPersonSync[dbColumn];
    const rightValue = rightPersonSync[dbColumn];

    if (!hasMeaningfulValue(rightValue)) {
      continue;
    }

    if (!hasMeaningfulValue(leftValue)) {
      if (mergeField === "gisPoint") {
        gisPointEwkt = rightValue as string;
      } else {
        (scalarUpdates as Record<string, unknown>)[field] = rightValue;
      }
      continue;
    }

    if (areValuesEquivalent(leftValue, rightValue)) {
      continue;
    }

    if (resolveConflictChoice(conflictResolutions, mergeField) === "right") {
      if (mergeField === "gisPoint") {
        gisPointEwkt = rightValue as string;
      } else {
        (scalarUpdates as Record<string, unknown>)[field] = rightValue;
      }
    }
  }

  // The date and the interaction link travel together. A date copied from the right
  // person without its activity id would show as "Manually set".
  if (scalarUpdates.lastInteraction !== undefined) {
    scalarUpdates.lastInteractionActivityId = rightPerson.lastInteractionActivityId;
  }

  scalarUpdates.updatedAt = new Date();

  return { gisPointEwkt, scalarUpdates };
}

async function writeMergedPerson(
  sw: SyncedWrite,
  leftPerson: MergePerson,
  rightPerson: MergePerson,
  conflictResolutions: MergeResolutions,
): Promise<void> {
  const leftPersonId = leftPerson.id;
  const { gisPointEwkt, scalarUpdates } = resolveScalarUpdates(
    leftPerson,
    rightPerson,
    conflictResolutions,
  );

  await sw.db.people.updateMany({
    data: scalarUpdates,
    where: { id: leftPersonId, userId: sw.userId },
  });
  sw.touch("people", [leftPersonId]);

  if (gisPointEwkt !== undefined) {
    if (gisPointEwkt) {
      await sw.db.$executeRaw`
        UPDATE people
        SET "gisPoint" = ST_GeogFromText(${gisPointEwkt}),
            updated_at = NOW()
        WHERE id = ${leftPersonId}::uuid AND user_id = ${sw.userId}::uuid
      `;
    } else {
      await sw.db.$executeRaw`
        UPDATE people
        SET "gisPoint" = NULL,
            updated_at = NOW()
        WHERE id = ${leftPersonId}::uuid AND user_id = ${sw.userId}::uuid
      `;
    }
  }
}

/** Merge two contacts on the transaction of `sw`. */
async function writeMerge(
  sw: SyncedWrite,
  ids: { leftPersonId: string; rightPersonId: string },
  conflictResolutions: MergeResolutions,
  log: DomainContext["log"],
) {
  const { leftPersonId, rightPersonId } = ids;

  // One statement in id order, so two merges of the same pair cannot deadlock. Everything that
  // decides the merge is read after it.
  await sw.db.$queryRaw`
    SELECT id FROM people
    WHERE id = ANY(${[leftPersonId, rightPersonId]}::uuid[]) AND user_id = ${sw.userId}::uuid
    ORDER BY id
    FOR UPDATE
  `;
  const mergePeople = await readMergePeople(sw.db, sw.userId, leftPersonId, rightPersonId);

  if (mergePeople.status === "ready") {
    const { leftPerson, rightPerson } = mergePeople;
    await writeMergedPerson(sw, leftPerson, rightPerson, conflictResolutions);
    await mergeContactPhones(sw, leftPersonId, rightPersonId, conflictResolutions);
    await mergeContactEmails(sw, leftPersonId, rightPersonId, conflictResolutions);
    await mergeContactSocials(sw, leftPersonId, rightPersonId, conflictResolutions).catch(
      (error: unknown) => {
        throw internal("contact_merge_socials_failed", error);
      },
    );
    await mergeContactGroupMemberships(sw, leftPersonId, rightPersonId);
    await mergeContactInteractionParticipants(sw, leftPersonId, rightPersonId);
    await mergeContactImportantDates(sw, leftPersonId, rightPersonId, conflictResolutions);
    await mergeContactRelationships(sw, leftPersonId, rightPersonId);
    await mergeContactAvatarFlag(sw, {
      conflictResolutions,
      leftHasAvatar: leftPerson.hasAvatar,
      leftPersonId,
      rightHasAvatar: rightPerson.hasAvatar,
    });

    const deleted = await sw.db.people.deleteMany({
      where: { id: rightPersonId, userId: sw.userId },
    });
    if (deleted.count === 0) {
      throw internal("contact_merge_failed", "Failed to delete merged contact");
    }
    sw.remove("people", [rightPersonId]);
  }

  const survivorId = mergePeople.status === "ready" ? leftPersonId : mergePeople.survivor.id;
  const response: MergeContactsResponse = {
    contact: await loadEnrichedContact(sw.db, sw.userId, survivorId, undefined, log),
    mergedFromPersonId:
      mergePeople.status === "ready" ? rightPersonId : mergePeople.mergedFromPersonId,
    mergedIntoPersonId: survivorId,
    personId: survivorId,
    userId: sw.userId,
  };

  return {
    merged: mergePeople.status === "ready",
    response,
    txid: await captureCurrentSyncTxid(sw.db),
  };
}

export async function mergeContacts(
  ctx: DomainContext,
  input: MergeContactsInput,
): Promise<{ data: MergeContactsResponse; txid: string; serverSequence: number }> {
  const { user, log } = ctx;
  const db = domainDb(ctx);
  const leftPersonId = input.leftPersonId.trim();
  const rightPersonId = input.rightPersonId.trim();
  const conflictResolutions = input.conflictResolutions ?? {};

  if (leftPersonId === rightPersonId) {
    throw new DomainError("Cannot merge the same contact", 400, "contact_merge_same_contact");
  }

  for (const [field, choice] of Object.entries(conflictResolutions)) {
    if (!MERGEABLE_FIELDS.has(field as MergeConflictField)) {
      throw new DomainError(`Unsupported conflict field: ${field}`, 400, "contact_merge_invalid");
    }
    if (choice !== "left" && choice !== "right") {
      throw new DomainError(
        `Invalid conflict choice for field: ${field}`,
        400,
        "contact_merge_invalid",
      );
    }
  }

  // A photo copy cannot run inside the transaction, so look the contacts up once before it.
  const preview = await readMergePeople(db, user.id, leftPersonId, rightPersonId);
  if (preview.status === "ready") {
    try {
      await copyMergedAvatarFile({
        conflictResolutions,
        leftPersonId,
        rightPersonId,
        userId: user.id,
      });
    } catch (error) {
      throw internal("contact_merge_failed", error);
    }
  }

  const { serverSequence, value } = await withSyncedWriteResult(ctx, (sw) =>
    writeMerge(sw, { leftPersonId, rightPersonId }, conflictResolutions, log),
  ).catch((error: unknown) => {
    if (error instanceof DomainError) {
      throw error;
    }
    throw internal("contact_merge_failed", error);
  });

  if (value.merged) {
    await awaitOrRunAfterCommit(
      ctx,
      () => discardContactAvatarFiles(user.id, [rightPersonId], log),
      "Failed to delete the photo of a merged contact",
    );
    runAfterCommit(ctx, scheduleMergeRecommendationsRefresh);
  }

  return { data: value.response, serverSequence: serverSequence ?? 0, txid: value.txid };
}

export type { MergeContactsInput };
