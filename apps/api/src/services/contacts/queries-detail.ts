import type {
  AvatarTransformOptions,
  GroupWithCount,
  RelationshipType,
  Tag,
} from "@bondery/schemas";
import type { DomainContext } from "../../domains/_shared/context.js";
import { domainDb } from "../../domains/_shared/domain-db.js";
import { toGroupDto, toTagDto } from "../../domains/_shared/prisma-helpers.js";
import { loadEnrichedContact } from "../../lib/contacts/enrichment.js";
import { findPersonIdBySocial } from "../../lib/contacts/socials.js";
import { extractAvatarOptions } from "../../lib/data/select-fragments.js";
import { badRequest, internal, notFound } from "../../lib/platform/errors/http-errors.js";
import {
  type BySocialQuery,
  isLookupPlatform,
  type ServiceLog,
  toContactPreview,
} from "./queries-shared.js";

type ContactDetailContext = Pick<DomainContext, "db" | "user"> & { log?: ServiceLog };

export async function getContact(
  ctx: ContactDetailContext,
  contactId: string,
  avatarOptions?: AvatarTransformOptions,
) {
  const { user } = ctx;
  const db = domainDb(ctx as DomainContext);
  const enrichedContact = await loadEnrichedContact(
    db,
    user.id,
    contactId,
    { avatarOptions },
    ctx.log,
  );

  if (!enrichedContact) {
    throw notFound("Contact not found", "contact_not_found");
  }

  return { contact: enrichedContact };
}

export async function listContactRelationships(
  ctx: ContactDetailContext,
  personId: string,
  avatarOptions?: AvatarTransformOptions,
) {
  const { user } = ctx;
  const db = domainDb(ctx as DomainContext);

  const person = await db.people.findFirst({
    select: { id: true },
    where: { id: personId, userId: user.id },
  });

  if (!person) {
    throw notFound("Contact not found", "contact_not_found");
  }

  const rows = await db.peopleRelationship.findMany({
    orderBy: { createdAt: "asc" },
    where: {
      OR: [{ sourcePersonId: personId }, { targetPersonId: personId }],
      userId: user.id,
    },
  });

  if (rows.length === 0) {
    return { relationships: [] };
  }

  const personIds = [
    ...new Set(
      rows.flatMap((relationship) => [relationship.sourcePersonId, relationship.targetPersonId]),
    ),
  ];

  const peopleRows = await db.people.findMany({
    select: {
      avatarUpdatedAt: true,
      firstName: true,
      hasAvatar: true,
      id: true,
      lastName: true,
    },
    where: { id: { in: personIds }, userId: user.id },
  });

  const peopleById = new Map(peopleRows.map((personRow) => [personRow.id, personRow]));

  const relationships = rows.flatMap((relationship) => {
    const sourcePerson = peopleById.get(relationship.sourcePersonId);
    const targetPerson = peopleById.get(relationship.targetPersonId);
    if (!sourcePerson || !targetPerson) {
      return [];
    }

    return [
      {
        createdAt: relationship.createdAt.toISOString(),
        id: relationship.id,
        relationshipType: relationship.relationshipType as RelationshipType,
        sourcePerson: toContactPreview(
          user.id,
          {
            avatarUpdatedAt: sourcePerson.avatarUpdatedAt,
            firstName: sourcePerson.firstName,
            hasAvatar: sourcePerson.hasAvatar,
            id: sourcePerson.id,
            lastName: sourcePerson.lastName,
          },
          avatarOptions,
        ),
        sourcePersonId: relationship.sourcePersonId,
        targetPerson: toContactPreview(
          user.id,
          {
            avatarUpdatedAt: targetPerson.avatarUpdatedAt,
            firstName: targetPerson.firstName,
            hasAvatar: targetPerson.hasAvatar,
            id: targetPerson.id,
            lastName: targetPerson.lastName,
          },
          avatarOptions,
        ),
        targetPersonId: relationship.targetPersonId,
        updatedAt: relationship.updatedAt.toISOString(),
        userId: relationship.userId,
      },
    ];
  });

  return { relationships };
}

export async function findContactBySocial(ctx: ContactDetailContext, query: BySocialQuery) {
  const { user } = ctx;
  const db = domainDb(ctx as DomainContext);
  const platform = query.platform?.trim() ?? "";
  const handle = query.handle?.trim() ?? "";
  const avatarOpts = extractAvatarOptions(query);

  if (!platform || !handle || !isLookupPlatform(platform)) {
    throw badRequest("Invalid platform or handle", "bad_request");
  }

  const personId = await findPersonIdBySocial(db, user.id, platform, handle);

  if (!personId) {
    return { exists: false as const };
  }

  const person = await db.people.findFirst({
    select: {
      avatarUpdatedAt: true,
      firstName: true,
      hasAvatar: true,
      id: true,
      lastName: true,
    },
    where: { id: personId, userId: user.id },
  });

  if (!person) {
    throw internal("internal_server_error", "Failed to find contact");
  }

  return {
    contact: toContactPreview(
      user.id,
      {
        avatarUpdatedAt: person.avatarUpdatedAt,
        firstName: person.firstName,
        hasAvatar: person.hasAvatar,
        id: person.id,
        lastName: person.lastName,
      },
      avatarOpts,
    ),
    exists: true as const,
  };
}

export async function getContactGroups(
  db: ReturnType<typeof domainDb>,
  userId: string,
  personId: string,
) {
  const contact = await db.people.findFirst({
    select: { id: true },
    where: { id: personId, userId },
  });

  if (!contact) {
    throw notFound("Contact not found", "contact_not_found");
  }

  const memberships = await db.peopleGroup.findMany({
    select: { groupId: true },
    where: { personId, userId },
  });

  const groupIds = memberships.map((membership) => membership.groupId);

  if (groupIds.length === 0) {
    return { groups: [] as GroupWithCount[] };
  }

  const [groups, groupMemberships] = await Promise.all([
    db.group.findMany({
      orderBy: { label: "asc" },
      where: { id: { in: groupIds }, userId },
    }),
    db.peopleGroup.findMany({
      select: { groupId: true },
      where: { groupId: { in: groupIds }, userId },
    }),
  ]);

  const countMap = new Map<string, number>();
  for (const item of groupMemberships) {
    const current = countMap.get(item.groupId) ?? 0;
    countMap.set(item.groupId, current + 1);
  }

  const groupsWithCounts: GroupWithCount[] = [];
  for (const group of groups) {
    groupsWithCounts.push({
      ...toGroupDto(group),
      contactCount: countMap.get(group.id) ?? 0,
    });
  }

  return { groups: groupsWithCounts };
}

export async function getContactTags(
  db: ReturnType<typeof domainDb>,
  userId: string,
  personId: string,
) {
  const contact = await db.people.findFirst({
    select: { id: true },
    where: { id: personId, userId },
  });

  if (!contact) {
    throw notFound("Contact not found", "contact_not_found");
  }

  const memberships = await db.peopleTag.findMany({
    include: { tag: true },
    orderBy: { tag: { label: "asc" } },
    where: { personId, userId },
  });

  const tags: Tag[] = memberships.map((membership) => toTagDto(membership.tag));

  return { tags };
}
