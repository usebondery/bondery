import type { Prisma } from "@bondery/db";
import { remapImportId } from "@bondery/helpers/ids";
import type { ImportResult } from "@bondery/schemas";
import type { ParsedBonderyExport } from "../../lib/import/parse-bondery-export-zip.js";
import { withSyncedWrite } from "../../lib/sync/synced-write.js";
import { markBulkImportCompleted } from "../../services/import/followup.js";
import type { DomainContext } from "../_shared/context.js";
import { scheduleMergeRecommendationsRefresh } from "../contacts/merge-recommendations.js";
import { attachImportedPhotos } from "./import-apply-photos.js";
import { prepareBonderyImport } from "./import-apply-prepare.js";
import {
  asDate,
  createManyCounted,
  createManyReturning,
  isValidLatLng,
  setGisPoint,
  typeResult,
} from "./import-helpers.js";

/** Raised transaction limit: a large address book writes thousands of rows in one commit. */
const BONDERY_IMPORT_TRANSACTION_TIMEOUT_MS = 120_000;

export async function applyParsedImport(
  ctx: DomainContext,
  parsed: ParsedBonderyExport,
): Promise<ImportResult> {
  const prepared = prepareBonderyImport(ctx, parsed);
  const {
    addressRows,
    educationRows,
    emailRows,
    groupRows,
    importantDateRows,
    interactionRows,
    knownGroupIds,
    knownPersonIds,
    linkedinRows,
    peopleToInsert,
    personRows,
    phoneRows,
    remapPersonId,
    socialRows,
    tagRows,
    userId,
    workRows,
  } = prepared;

  const written = await withSyncedWrite(
    ctx,
    async (sw) => {
      const { db } = sw;

      const insertedGroups = await createManyReturning(groupRows, (data) =>
        db.group.createManyAndReturn({ data, skipDuplicates: true }),
      );
      const insertedTags = await createManyReturning(tagRows, (data) =>
        db.tag.createManyAndReturn({ data, skipDuplicates: true }),
      );
      const storedTags = await db.tag.findMany({
        select: { id: true, label: true },
        where: { userId },
      });
      const tagIdByLowerLabel = new Map(storedTags.map((row) => [row.label.toLowerCase(), row.id]));
      const realTagIds = new Map<string, string>();
      for (const tag of parsed.tags) {
        const realId = tagIdByLowerLabel.get(tag.label.toLowerCase());
        if (realId) {
          realTagIds.set(tag.id, realId);
        }
      }
      sw.touch(
        "groups",
        insertedGroups.map((row) => row.id),
      );
      sw.touch(
        "tags",
        insertedTags.map((row) => row.id),
      );

      const insertedPeople = await createManyReturning(personRows, (data) =>
        db.people.createManyAndReturn({ data, skipDuplicates: true }),
      );
      const insertedPersonIds = new Set(insertedPeople.map((row) => row.id));
      sw.touch(
        "people",
        insertedPeople.map((row) => row.id),
      );

      const insertedPhones = await createManyReturning(phoneRows, (data) =>
        db.peoplePhone.createManyAndReturn({ data, skipDuplicates: true }),
      );
      const insertedEmails = await createManyReturning(emailRows, (data) =>
        db.peopleEmail.createManyAndReturn({ data, skipDuplicates: true }),
      );
      const insertedSocials = await createManyReturning(socialRows, (data) =>
        db.peopleSocial.createManyAndReturn({ data, skipDuplicates: true }),
      );
      const insertedAddresses = await createManyReturning(addressRows, (data) =>
        db.peopleAddress.createManyAndReturn({ data, skipDuplicates: true }),
      );
      const insertedImportantDates = await createManyReturning(importantDateRows, (data) =>
        db.peopleImportantDate.createManyAndReturn({ data, skipDuplicates: true }),
      );
      sw.touch(
        "people_phones",
        insertedPhones.map((row) => row.id),
      );
      sw.touch(
        "people_emails",
        insertedEmails.map((row) => row.id),
      );
      sw.touch(
        "people_socials",
        insertedSocials.map((row) => row.id),
      );
      sw.touch(
        "people_addresses",
        insertedAddresses.map((row) => row.id),
      );
      sw.touch(
        "people_important_dates",
        insertedImportantDates.map((row) => row.id),
      );

      await createManyCounted(linkedinRows, (data) =>
        db.peopleLinkedin.createMany({ data, skipDuplicates: true }),
      );
      const storedLinkedin = await db.peopleLinkedin.findMany({
        select: { id: true, personId: true },
        where: { personId: { in: linkedinRows.map((row) => row.personId) }, userId },
      });
      const storedLinkedinIdByPersonId = new Map(
        storedLinkedin.map((row) => [row.personId, row.id]),
      );
      const remappedLinkedinIdByPersonId = new Map(
        linkedinRows.map((row) => [row.personId, row.id]),
      );
      const personIdByRemappedLinkedinId = new Map(
        linkedinRows.flatMap((row) => (row.personId ? [[row.id, row.personId] as const] : [])),
      );
      const resolvedWorkRows = workRows.flatMap((row) => {
        const personId = personIdByRemappedLinkedinId.get(row.peopleLinkedinId);
        const storedId = personId ? storedLinkedinIdByPersonId.get(personId) : undefined;
        const remappedId = personId ? remappedLinkedinIdByPersonId.get(personId) : undefined;
        if (!storedId || storedId !== remappedId) {
          return [];
        }
        return [{ ...row, peopleLinkedinId: storedId }];
      });
      const resolvedEducationRows = educationRows.flatMap((row) => {
        const personId = personIdByRemappedLinkedinId.get(row.peopleLinkedinId);
        const storedId = personId ? storedLinkedinIdByPersonId.get(personId) : undefined;
        const remappedId = personId ? remappedLinkedinIdByPersonId.get(personId) : undefined;
        if (!storedId || storedId !== remappedId) {
          return [];
        }
        return [{ ...row, peopleLinkedinId: storedId }];
      });
      await createManyCounted(resolvedWorkRows, (data) =>
        db.peopleWorkHistory.createMany({ data, skipDuplicates: true }),
      );
      await createManyCounted(resolvedEducationRows, (data) =>
        db.peopleEducationHistory.createMany({ data, skipDuplicates: true }),
      );

      const insertedInteractions = await createManyReturning(interactionRows, (data) =>
        db.interaction.createManyAndReturn({ data, skipDuplicates: true }),
      );
      const insertedInteractionIds = new Set(insertedInteractions.map((row) => row.id));

      const participantRows: Prisma.InteractionParticipantCreateManyInput[] = [];
      let skippedParticipants = 0;
      for (const interaction of parsed.interactions) {
        const interactionId = remapImportId({
          sourceId: interaction.id,
          table: "interactions",
          userId,
        });
        for (const participantSourceId of interaction.participantIds) {
          const personId = remapPersonId(participantSourceId);
          if (!knownPersonIds.has(personId)) {
            skippedParticipants += 1;
            continue;
          }
          participantRows.push({
            createdAt: asDate(interaction.createdAt),
            interactionId,
            personId,
          });
        }
      }
      await createManyCounted(participantRows, (data) =>
        db.interactionParticipant.createMany({ data, skipDuplicates: true }),
      );

      for (const person of peopleToInsert) {
        const personId = remapPersonId(person.id);
        if (!insertedPersonIds.has(personId) || !person.lastInteractionActivityId) {
          continue;
        }
        const interactionId = remapImportId({
          sourceId: person.lastInteractionActivityId,
          table: "interactions",
          userId,
        });
        if (!insertedInteractionIds.has(interactionId)) {
          continue;
        }
        await db.people.updateMany({
          data: { lastInteractionActivityId: interactionId },
          where: { id: personId, userId },
        });
      }

      const relationshipRows: Prisma.PeopleRelationshipCreateManyInput[] = [];
      let skippedRelationships = 0;
      for (const relationship of parsed.relationships) {
        const sourcePersonId = remapPersonId(relationship.sourcePersonId);
        const targetPersonId = remapPersonId(relationship.targetPersonId);
        if (!knownPersonIds.has(sourcePersonId) || !knownPersonIds.has(targetPersonId)) {
          skippedRelationships += 1;
          continue;
        }
        relationshipRows.push({
          createdAt: asDate(relationship.createdAt),
          id: remapImportId({ sourceId: relationship.id, table: "people_relationships", userId }),
          relationshipType: relationship.relationshipType,
          sourcePersonId,
          targetPersonId,
          updatedAt: asDate(relationship.updatedAt),
          userId,
        });
      }
      const insertedRelationships = await createManyCounted(relationshipRows, (data) =>
        db.peopleRelationship.createMany({ data, skipDuplicates: true }),
      );

      const groupMembershipRows: Prisma.PeopleGroupCreateManyInput[] = [];
      let skippedGroupMemberships = 0;
      for (const membership of parsed.groupMemberships) {
        const personId = remapPersonId(membership.personId);
        const groupId = remapImportId({ sourceId: membership.groupId, table: "groups", userId });
        if (!knownPersonIds.has(personId) || !knownGroupIds.has(groupId)) {
          skippedGroupMemberships += 1;
          continue;
        }
        groupMembershipRows.push({
          createdAt: asDate(membership.createdAt),
          groupId,
          id: remapImportId({ sourceId: membership.id, table: "people_groups", userId }),
          personId,
          userId,
        });
      }
      const insertedGroupMemberships = await createManyReturning(groupMembershipRows, (data) =>
        db.peopleGroup.createManyAndReturn({ data, skipDuplicates: true }),
      );
      sw.touch(
        "people_groups",
        insertedGroupMemberships.map((row) => row.id),
      );

      const tagMembershipRows: Prisma.PeopleTagCreateManyInput[] = [];
      let skippedTagMemberships = 0;
      for (const membership of parsed.tagMemberships) {
        const personId = remapPersonId(membership.personId);
        const tagId = realTagIds.get(membership.tagId);
        if (!knownPersonIds.has(personId) || !tagId) {
          skippedTagMemberships += 1;
          continue;
        }
        tagMembershipRows.push({
          createdAt: asDate(membership.createdAt),
          id: remapImportId({ sourceId: membership.id, table: "people_tags", userId }),
          personId,
          tagId,
          userId,
        });
      }
      const insertedTagMemberships = await createManyReturning(tagMembershipRows, (data) =>
        db.peopleTag.createManyAndReturn({ data, skipDuplicates: true }),
      );
      sw.touch(
        "people_tags",
        insertedTagMemberships.map((row) => row.id),
      );

      const gisTargets = [
        ...insertedPeople.map((row) => ({ row, table: "people" as const })),
        ...insertedAddresses.map((row) => ({ row, table: "people_addresses" as const })),
      ];
      for (const { row, table } of gisTargets) {
        if (
          row.latitude !== null &&
          row.longitude !== null &&
          isValidLatLng(row.latitude, row.longitude)
        ) {
          await setGisPoint(db, {
            id: row.id,
            latitude: row.latitude,
            longitude: row.longitude,
            table,
            userId,
          });
        }
      }

      return {
        groupMembershipRows,
        insertedGroupMemberships,
        insertedGroups,
        insertedInteractions,
        insertedPeople,
        insertedPersonIds,
        insertedRelationships,
        insertedTagMemberships,
        insertedTags,
        interactionRows,
        relationshipRows,
        skippedGroupMemberships,
        skippedParticipants,
        skippedRelationships,
        skippedTagMemberships,
        tagMembershipRows,
      };
    },
    { timeoutMs: BONDERY_IMPORT_TRANSACTION_TIMEOUT_MS },
  );

  const photosResult = await attachImportedPhotos({
    ctx,
    insertedPeople: written.insertedPeople,
    insertedPersonIds: written.insertedPersonIds,
    photos: parsed.photos,
    photosSkipped: parsed.photosSkipped,
    remapPersonId,
  });

  scheduleMergeRecommendationsRefresh(ctx);

  if (parsed.people.length > 0) {
    try {
      await markBulkImportCompleted(ctx);
    } catch (error) {
      ctx.log?.error({ err: error }, "Failed to mark bulk import completed after writes");
    }
  }

  return {
    groupMemberships: typeResult(
      written.groupMembershipRows.length,
      written.insertedGroupMemberships.length,
      written.skippedGroupMemberships,
    ),
    groups: typeResult(groupRows.length, written.insertedGroups.length),
    interactions: typeResult(
      written.interactionRows.length,
      written.insertedInteractions.length,
      written.skippedParticipants,
    ),
    people: typeResult(personRows.length, written.insertedPeople.length),
    photos: photosResult,
    relationships: typeResult(
      written.relationshipRows.length,
      written.insertedRelationships,
      written.skippedRelationships,
    ),
    tagMemberships: typeResult(
      written.tagMembershipRows.length,
      written.insertedTagMemberships.length,
      written.skippedTagMemberships,
    ),
    tags: typeResult(tagRows.length, written.insertedTags.length),
  };
}
