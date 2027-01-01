import type { AvatarTransformOptions, Contact, ImportantDateType } from "@bondery/schemas";
import type { DomainContext } from "../../domains/_shared/context.js";
import { domainDb } from "../../domains/_shared/domain-db.js";
import { getContactAvatarStoragePath } from "../../lib/contacts/avatar-storage.js";
import { attachContactExtras } from "../../lib/contacts/enrichment.js";
import { generateVCard } from "../../lib/contacts/vcard.js";
import { contactDetailSelect, mapContactDetailRecord } from "../../lib/data/prisma-mappers.js";
import { internal, notFound } from "../../lib/platform/errors/http-errors.js";
import { mapInBatches } from "../../lib/platform/map-in-batches.js";
import { AVATARS_BUCKET, getStorage } from "../../lib/storage/get-storage.js";
import { withEmptyChannels, withEmptySocials } from "./helpers.js";
import { IMPORTANT_DATE_TYPES, type ServiceLog } from "./queries-shared.js";

const PHOTO_READ_CONCURRENCY = 8;
const MULTIPLE_CONTACTS_FILENAME = "contacts.vcf";

type VCardExportContext = Pick<DomainContext, "db" | "user"> & { log?: ServiceLog };

interface VCardExport {
  filename: string;
  vcard: string;
}

interface VCardDetails {
  categories: string[];
  importantDates: Array<{ date: string; type: ImportantDateType }>;
}

/** The stored photo for an export. A storage failure exports the card without a photo. */
async function readStoredAvatar(
  ctx: VCardExportContext,
  contactId: string,
): Promise<Buffer | null> {
  try {
    return await getStorage().get(
      AVATARS_BUCKET,
      getContactAvatarStoragePath(ctx.user.id, contactId),
    );
  } catch (error) {
    ctx.log?.error(
      { err: error, personId: contactId },
      "Failed to read the avatar for vCard export",
    );
    return null;
  }
}

/** Phones, emails, links and addresses. A failure exports the cards without them. */
async function attachChannels(
  ctx: VCardExportContext,
  contacts: ReturnType<typeof mapContactDetailRecord>[],
  avatarOptions?: AvatarTransformOptions,
): Promise<Contact[]> {
  try {
    const db = domainDb(ctx as DomainContext);
    return (await attachContactExtras(db, ctx.user.id, contacts, {
      addresses: true,
      avatarOptions,
    })) as Contact[];
  } catch (error) {
    ctx.log?.error(
      { err: error },
      "Failed to attach contact channels/social media for vCard export",
    );
    return withEmptySocials(withEmptyChannels(contacts)) as unknown as Contact[];
  }
}

/** Important dates and tags by person. A failure exports the cards without them. */
async function loadDetails(
  ctx: VCardExportContext,
  contactIds: string[],
): Promise<Map<string, VCardDetails>> {
  const detailsByPersonId = new Map<string, VCardDetails>(
    contactIds.map((id) => [id, { categories: [], importantDates: [] }]),
  );
  const userId = ctx.user.id;

  try {
    const db = domainDb(ctx as DomainContext);
    const [importantDates, peopleTags] = await Promise.all([
      db.peopleImportantDate.findMany({
        select: { date: true, personId: true, type: true },
        where: { personId: { in: contactIds }, userId },
      }),
      db.peopleTag.findMany({
        select: { personId: true, tag: { select: { label: true } } },
        where: { personId: { in: contactIds }, tag: { userId }, userId },
      }),
    ]);

    for (const { date, personId, type } of importantDates) {
      if (IMPORTANT_DATE_TYPES.includes(type as ImportantDateType)) {
        detailsByPersonId.get(personId)?.importantDates.push({
          date: date.toISOString().slice(0, 10),
          type: type as ImportantDateType,
        });
      }
    }
    for (const { personId, tag } of peopleTags) {
      detailsByPersonId.get(personId)?.categories.push(tag.label);
    }
  } catch (error) {
    ctx.log?.warn?.({ err: error }, "Failed to fetch important dates/tags for vCard export");
  }

  return detailsByPersonId;
}

function exportFilename(contacts: Contact[]): string {
  const [contact] = contacts;
  if (contacts.length !== 1 || contact === undefined) {
    return MULTIPLE_CONTACTS_FILENAME;
  }
  return `${[contact.firstName || "contact", contact.lastName].filter(Boolean).join("_")}.vcf`;
}

/**
 * The cards of some contacts in one file, in the order of the ids. It leaves out an id that does not
 * exist or belongs to another user, and the number of queries does not grow with the number of ids.
 *
 * @throws `contact_not_found` when no contact is left.
 */
export async function getContactsVCardExport(
  ctx: VCardExportContext,
  contactIds: string[],
  avatarOptions?: AvatarTransformOptions,
): Promise<VCardExport> {
  const records = await domainDb(ctx as DomainContext).people.findMany({
    select: contactDetailSelect,
    where: { id: { in: contactIds }, userId: ctx.user.id },
  });
  const recordsById = new Map(records.map((record) => [record.id, record]));
  const orderedRecords = [...new Set(contactIds)].flatMap((id) => recordsById.get(id) ?? []);
  const ids = orderedRecords.map(({ id }) => id);

  if (ids.length === 0) {
    throw notFound("Contact not found", "contact_not_found");
  }

  const [contacts, detailsByPersonId, photos] = await Promise.all([
    attachChannels(ctx, orderedRecords.map(mapContactDetailRecord), avatarOptions),
    loadDetails(ctx, ids),
    mapInBatches(orderedRecords, PHOTO_READ_CONCURRENCY, async ({ hasAvatar, id }) =>
      hasAvatar ? await readStoredAvatar(ctx, id) : null,
    ),
  ]);

  try {
    const cards = contacts.map((contact, index) =>
      generateVCard(contact, {
        ...detailsByPersonId.get(contact.id),
        photoJpeg: photos[index] ?? null,
      }),
    );
    return { filename: exportFilename(contacts), vcard: cards.join("") };
  } catch (error) {
    ctx.log?.error({ err: error }, "Failed to generate vCard");
    throw internal("failed_to_generate_vcard", error);
  }
}

export function getContactVCardExport(
  ctx: VCardExportContext,
  contactId: string,
  avatarOptions?: AvatarTransformOptions,
): Promise<VCardExport> {
  return getContactsVCardExport(ctx, [contactId], avatarOptions);
}
