import type { Prisma } from "@bondery/db";
import { remapImportId } from "@bondery/helpers/ids";
import { clampContactIdentity } from "../../lib/contacts/clamp-identity.js";
import type { ParsedBonderyExport } from "../../lib/import/parse-bondery-export-zip.js";
import { sanitizeNotesHtml } from "../../lib/notes/sanitize-notes-html.js";
import type { DomainContext } from "../_shared/context.js";
import { asDate, asDateOrNull } from "./import-helpers.js";

export function prepareBonderyImport(ctx: DomainContext, parsed: ParsedBonderyExport) {
  const userId = ctx.user.id;
  const myselfSourceIds = new Set(parsed.myself.map((person) => person.id));

  const remapPersonId = (sourceId: string): string => {
    if (myselfSourceIds.has(sourceId)) {
      return userId;
    }
    return remapImportId({ sourceId, table: "people", userId });
  };

  const knownPersonIds = new Set<string>([userId]);
  for (const person of parsed.myself) {
    knownPersonIds.add(remapPersonId(person.id));
  }
  for (const person of parsed.people) {
    knownPersonIds.add(remapPersonId(person.id));
  }

  const peopleToInsert = parsed.people;

  const groupRows = parsed.groups.map((group) => ({
    color: group.color,
    createdAt: asDate(group.createdAt),
    emoji: group.emoji,
    id: remapImportId({ sourceId: group.id, table: "groups", userId }),
    label: group.label,
    updatedAt: asDate(group.updatedAt),
    userId,
  }));

  const tagRows = parsed.tags.map((tag) => ({
    color: tag.color,
    createdAt: asDate(tag.createdAt),
    id: remapImportId({ sourceId: tag.id, table: "tags", userId }),
    label: tag.label,
    updatedAt: asDate(tag.updatedAt),
    userId,
  }));

  const knownGroupIds = new Set(groupRows.map((row) => row.id));
  const knownTagIds = new Set(tagRows.map((row) => row.id));

  const personRows = peopleToInsert.map((person) => ({
    ...clampContactIdentity({
      firstName: person.firstName,
      headline: person.headline,
      lastName: person.lastName,
      middleName: person.middleName,
    }),
    createdAt: asDate(person.createdAt),
    hasAvatar: false,
    id: remapPersonId(person.id),
    keepFrequencyDays: person.keepFrequencyDays,
    language: person.language,
    lastInteraction: asDateOrNull(person.lastInteraction),
    latitude: person.latitude,
    location: person.location,
    longitude: person.longitude,
    myself: false,
    // ZIP content is client-controlled: sanitize like any other notes write.
    notes: sanitizeNotesHtml(person.notes),
    notesUpdatedAt: asDateOrNull(person.notesUpdatedAt),
    timezone: person.timezone,
    updatedAt: asDate(person.updatedAt),
    userId,
  }));

  const phoneRows = peopleToInsert.flatMap((person) =>
    person.phones.map((phone) => ({
      createdAt: asDate(phone.createdAt),
      id: remapImportId({ sourceId: phone.id, table: "people_phones", userId }),
      personId: remapPersonId(person.id),
      preferred: phone.preferred,
      prefix: phone.prefix,
      sortOrder: phone.sortOrder,
      type: phone.type,
      updatedAt: asDate(phone.updatedAt),
      userId,
      value: phone.value,
    })),
  );
  const emailRows = peopleToInsert.flatMap((person) =>
    person.emails.map((email) => ({
      createdAt: asDate(email.createdAt),
      id: remapImportId({ sourceId: email.id, table: "people_emails", userId }),
      personId: remapPersonId(person.id),
      preferred: email.preferred,
      sortOrder: email.sortOrder,
      type: email.type,
      updatedAt: asDate(email.updatedAt),
      userId,
      value: email.value,
    })),
  );
  const socialRows = peopleToInsert.flatMap((person) =>
    person.socials.map((social) => ({
      connectedAt: asDateOrNull(social.connectedAt),
      createdAt: asDate(social.createdAt),
      handle: social.handle,
      id: remapImportId({ sourceId: social.id, table: "people_socials", userId }),
      personId: remapPersonId(person.id),
      platform: social.platform,
      updatedAt: asDate(social.updatedAt),
      userId,
    })),
  );
  const addressRows = peopleToInsert.flatMap((person) =>
    person.addresses.map((address) => ({
      addressCity: address.addressCity,
      addressCountry: address.addressCountry,
      addressCountryCode: address.addressCountryCode,
      addressFormatted: address.addressFormatted,
      addressGeocodeSource: address.addressGeocodeSource,
      addressGranularity: address.addressGranularity,
      addressLine1: address.addressLine1,
      addressLine2: address.addressLine2,
      addressPostalCode: address.addressPostalCode,
      addressState: address.addressState,
      addressStateCode: address.addressStateCode,
      createdAt: asDate(address.createdAt),
      geocodeConfidence: address.geocodeConfidence,
      id: remapImportId({ sourceId: address.id, table: "people_addresses", userId }),
      label: address.label,
      latitude: address.latitude,
      longitude: address.longitude,
      personId: remapPersonId(person.id),
      sortOrder: address.sortOrder,
      timezone: address.timezone,
      type: address.type,
      updatedAt: asDate(address.updatedAt),
      userId,
      value: address.value,
    })),
  );
  const importantDateRows = peopleToInsert.flatMap((person) =>
    person.importantDates.map((item) => ({
      createdAt: asDate(item.createdAt),
      date: asDate(item.date),
      id: remapImportId({ sourceId: item.id, table: "people_important_dates", userId }),
      note: item.note,
      notifyDaysBefore: item.notifyDaysBefore,
      personId: remapPersonId(person.id),
      type: item.type,
      updatedAt: asDate(item.updatedAt),
      userId,
    })),
  );

  const linkedinRows: Prisma.PeopleLinkedinCreateManyInput[] = [];
  const workRows: Prisma.PeopleWorkHistoryCreateManyInput[] = [];
  const educationRows: Prisma.PeopleEducationHistoryCreateManyInput[] = [];
  for (const person of peopleToInsert) {
    if (!person.linkedin) {
      continue;
    }
    const personId = remapPersonId(person.id);
    const peopleLinkedinId = remapImportId({
      sourceId: person.id,
      table: "people_linkedin",
      userId,
    });
    linkedinRows.push({
      bio: person.linkedin.bio,
      createdAt: asDate(person.createdAt),
      id: peopleLinkedinId,
      personId,
      updatedAt: asDate(person.updatedAt),
      userId,
    });
    for (const work of person.linkedin.workHistory) {
      workRows.push({
        companyLinkedinId: work.companyLinkedinId,
        companyName: work.companyName,
        createdAt: asDate(work.createdAt),
        description: work.description,
        employmentType: work.employmentType,
        endDate: asDateOrNull(work.endDate),
        id: remapImportId({ sourceId: work.id, table: "people_work_history", userId }),
        location: work.location,
        peopleLinkedinId,
        startDate: asDateOrNull(work.startDate),
        title: work.title,
        updatedAt: asDate(work.updatedAt),
        userId,
      });
    }
    for (const education of person.linkedin.educationHistory) {
      educationRows.push({
        createdAt: asDate(education.createdAt),
        degree: education.degree,
        description: education.description,
        endDate: asDateOrNull(education.endDate),
        id: remapImportId({ sourceId: education.id, table: "people_education_history", userId }),
        peopleLinkedinId,
        schoolLinkedinId: education.schoolLinkedinId,
        schoolName: education.schoolName,
        startDate: asDateOrNull(education.startDate),
        updatedAt: asDate(education.updatedAt),
        userId,
      });
    }
  }

  const interactionRows = parsed.interactions.map((interaction) => ({
    createdAt: asDate(interaction.createdAt),
    date: asDate(interaction.date),
    description: interaction.description,
    id: remapImportId({ sourceId: interaction.id, table: "interactions", userId }),
    title: interaction.title,
    type: interaction.type,
    updatedAt: asDate(interaction.updatedAt),
    userId,
  }));

  return {
    addressRows,
    educationRows,
    emailRows,
    groupRows,
    importantDateRows,
    interactionRows,
    knownGroupIds,
    knownPersonIds,
    knownTagIds,
    linkedinRows,
    peopleToInsert,
    personRows,
    phoneRows,
    remapPersonId,
    socialRows,
    tagRows,
    userId,
    workRows,
  };
}
