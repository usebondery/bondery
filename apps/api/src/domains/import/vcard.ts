import type { PrismaClient } from "@bondery/db";
import { formatPlaceLabel } from "@bondery/helpers";
import {
  upgradeLegacyYearlessDate,
  type VCardImportCommitResponse,
  type VCardPreparedContact,
  type VCardSourceId,
} from "@bondery/schemas";
import {
  setContactHasAvatarSynced,
  uploadContactAvatarFile,
} from "../../lib/contacts/avatar-storage.js";
import { clampContactIdentity } from "../../lib/contacts/clamp-identity.js";
import { decodeDataUri } from "../../lib/import/decode-data-uri.js";
import {
  assignContactsToDefaultImportGroup,
  type DefaultImportGroupKey,
  toVCardImportGroupKey,
} from "../../lib/import/default-groups.js";
import {
  type FetchedImage,
  fetchImage,
  IMAGE_FETCH_CONCURRENCY,
} from "../../lib/outbound/fetch-image.js";
import { validateImageMagicBytes, validateImageUpload } from "../../lib/platform/config.js";
import { internal } from "../../lib/platform/errors/http-errors.js";
import { mapInBatches } from "../../lib/platform/map-in-batches.js";
import { type SyncedWrite, withSyncedWrite } from "../../lib/sync/synced-write.js";
import type { DomainContext } from "../_shared/context.js";
import { scheduleMergeRecommendationsRefresh } from "../contacts/merge-recommendations.js";

/** Raised transaction limit: a large address book writes thousands of rows in one commit. */
const VCARD_IMPORT_TRANSACTION_TIMEOUT_MS = 120_000;

type ContactPersonPair = { contact: VCardPreparedContact; personId: string };

const SOCIAL_FIELDS = [
  "linkedin",
  "instagram",
  "whatsapp",
  "facebook",
  "signal",
  "website",
] as const;

function buildSocialRows(userId: string, pairs: ContactPersonPair[]) {
  return pairs.flatMap(({ contact, personId }) =>
    SOCIAL_FIELDS.flatMap((platform) => {
      const handle = contact[platform];
      return handle ? [{ handle, personId, platform, userId }] : [];
    }),
  );
}

function buildAddressRows(userId: string, pairs: ContactPersonPair[]) {
  return pairs.flatMap(({ contact, personId }) => {
    const valid = contact.addresses.filter((address) => address.validity === "valid");
    const sorted = [
      ...valid.filter((address) => address.preferred),
      ...valid.filter((address) => !address.preferred),
    ];
    return sorted.map((address, sortOrder) => ({
      addressCity: address.addressCity,
      addressCountry: address.addressCountry,
      addressCountryCode: address.addressCountryCode,
      addressFormatted: address.addressFormatted,
      addressGeocodeSource: address.geocodeSource,
      addressGranularity: address.addressLine1 ? "address" : "city",
      addressLine1: address.addressLine1,
      addressLine2: address.addressLine2,
      addressPostalCode: address.addressPostalCode,
      addressState: address.addressState,
      addressStateCode: address.addressStateCode,
      geocodeConfidence: address.validity === "valid" ? "verified" : "unverifiable",
      label: null,
      latitude: address.latitude,
      longitude: address.longitude,
      personId,
      sortOrder,
      timezone: address.timezone,
      type: address.type,
      userId,
      value: address.value,
    }));
  });
}

/** The address that sets a person's map point, location label and timezone. */
function pickLocationAddress(contact: VCardPreparedContact) {
  const validAddresses = contact.addresses.filter(
    (address) => address.validity === "valid" && address.latitude && address.longitude,
  );
  const picked =
    validAddresses.find((address) => address.preferred) ??
    validAddresses.find((address) => address.type === "home") ??
    validAddresses[0];

  if (!picked || picked.latitude === null || picked.longitude === null) {
    return null;
  }
  return picked;
}

/**
 * Copy each person's preferred address to the person row (map point, location, timezone) in one
 * statement. The timezone only changes when the address has one.
 */
async function applyPreferredAddresses(
  db: PrismaClient,
  userId: string,
  pairs: ContactPersonPair[],
): Promise<void> {
  const ids: string[] = [];
  const ewkts: string[] = [];
  const locations: string[] = [];
  const timezones: (string | null)[] = [];

  for (const { contact, personId } of pairs) {
    const picked = pickLocationAddress(contact);
    if (!picked) {
      continue;
    }
    const locationLabel =
      formatPlaceLabel({
        city: picked.addressCity ?? undefined,
        countryCode: picked.addressCountryCode ?? undefined,
        state: picked.addressState ?? undefined,
      }) ||
      picked.addressCity ||
      picked.value;

    ids.push(personId);
    ewkts.push(`SRID=4326;POINT(${picked.longitude} ${picked.latitude})`);
    locations.push(locationLabel);
    timezones.push(picked.timezone || null);
  }

  if (ids.length === 0) {
    return;
  }

  await db.$executeRaw`
    UPDATE people AS p
    SET "gisPoint" = ST_GeogFromText(v.ewkt),
        location = v.location,
        timezone = COALESCE(v.timezone, p.timezone),
        updated_at = NOW()
    FROM unnest(${ids}::uuid[], ${ewkts}::text[], ${locations}::text[], ${timezones}::text[])
      AS v(id, ewkt, location, timezone)
    WHERE p.id = v.id AND p.user_id = ${userId}::uuid
  `;
}

/** Insert the people and their child rows. Every inserted id goes to the sync log. */
async function writeContacts(
  sw: SyncedWrite,
  contacts: VCardPreparedContact[],
  groupKey: DefaultImportGroupKey,
): Promise<ContactPersonPair[]> {
  const { db, userId } = sw;

  const insertedPeople = await db.people.createManyAndReturn({
    data: contacts.map((contact) => ({
      firstName: contact.firstName,
      headline: contact.headline,
      lastName: contact.lastName,
      middleName: contact.middleName,
      myself: false,
      userId,
    })),
    select: { id: true },
  });
  sw.touch(
    "people",
    insertedPeople.map((person) => person.id),
  );

  // `createManyAndReturn` returns one row per input row, in input order.
  const pairs = contacts.flatMap((contact, index) => {
    const personId = insertedPeople[index]?.id;
    return personId === undefined ? [] : [{ contact, personId }];
  });

  const phones = await db.peoplePhone.createManyAndReturn({
    data: pairs.flatMap(({ contact, personId }) =>
      contact.phones.map((phone, sortOrder) => ({
        personId,
        preferred: phone.preferred,
        prefix: phone.prefix,
        sortOrder,
        type: phone.type,
        userId,
        value: phone.value,
      })),
    ),
    select: { id: true },
  });
  sw.touch(
    "people_phones",
    phones.map((row) => row.id),
  );

  const emails = await db.peopleEmail.createManyAndReturn({
    data: pairs.flatMap(({ contact, personId }) =>
      contact.emails.map((email, sortOrder) => ({
        personId,
        preferred: email.preferred,
        sortOrder,
        type: email.type,
        userId,
        value: email.value,
      })),
    ),
    select: { id: true },
  });
  sw.touch(
    "people_emails",
    emails.map((row) => row.id),
  );

  const addresses = await db.peopleAddress.createManyAndReturn({
    data: buildAddressRows(userId, pairs),
    select: { id: true },
  });
  sw.touch(
    "people_addresses",
    addresses.map((row) => row.id),
  );

  await applyPreferredAddresses(db, userId, pairs);

  const socials = await db.peopleSocial.createManyAndReturn({
    data: buildSocialRows(userId, pairs),
    select: { id: true },
    skipDuplicates: true,
  });
  sw.touch(
    "people_socials",
    socials.map((row) => row.id),
  );

  const dates = await db.peopleImportantDate.createManyAndReturn({
    data: pairs.flatMap(({ contact, personId }) =>
      (contact.importantDates || []).map((event) => ({
        date: new Date(upgradeLegacyYearlessDate(event.date)),
        note: event.note,
        notifyDaysBefore: null,
        personId,
        type: event.type,
        userId,
      })),
    ),
    select: { id: true },
  });
  sw.touch(
    "people_important_dates",
    dates.map((row) => row.id),
  );

  await assignContactsToDefaultImportGroup(
    sw,
    groupKey,
    pairs.map((pair) => pair.personId),
  );

  return pairs;
}

/**
 * Insert the contacts and write the sync log in one transaction. A failed statement aborts the
 * whole import, so nothing is half written.
 */
async function insertContacts(
  ctx: DomainContext,
  contacts: VCardPreparedContact[],
  groupKey: DefaultImportGroupKey,
): Promise<ContactPersonPair[]> {
  try {
    return await withSyncedWrite(ctx, (sw) => writeContacts(sw, contacts, groupKey), {
      timeoutMs: VCARD_IMPORT_TRANSACTION_TIMEOUT_MS,
    });
  } catch (error) {
    throw internal("import_vcard_failed", error instanceof Error ? error.message : "Insert failed");
  }
}

/** Decode and validate a photo that the vCard carries as a data URI. */
function readEmbeddedPhoto(dataUri: string): FetchedImage | null {
  const decoded = decodeDataUri(dataUri);
  if (!decoded) {
    return null;
  }
  const { buffer, contentType } = decoded;
  const validation = validateImageUpload({ size: buffer.length, type: contentType });
  return validation.isValid && validateImageMagicBytes(buffer)
    ? { bytes: buffer, contentType }
    : null;
}

/** Read, validate and store one vCard photo file. Returns true when the file was stored. */
async function storeVCardAvatar(
  ctx: DomainContext,
  avatarUri: string,
  personId: string,
): Promise<boolean> {
  const image = avatarUri.startsWith("data:")
    ? readEmbeddedPhoto(avatarUri)
    : await fetchImage(avatarUri, { purpose: "vcard_photo" });
  if (!image) {
    return false;
  }

  await uploadContactAvatarFile(ctx.user.id, personId, image.bytes, image.contentType);
  return true;
}

/**
 * Fetch and store the photos first. They are slow external I/O and must not sit inside a
 * transaction. One short transaction then sets `has_avatar` for every stored photo and writes
 * the sync log.
 */
async function attachAvatars(ctx: DomainContext, pairs: ContactPersonPair[]): Promise<void> {
  const withAvatar = pairs.filter(({ contact }) => contact.avatarUri);
  const stored = await mapInBatches(
    withAvatar,
    IMAGE_FETCH_CONCURRENCY,
    async ({ contact, personId }): Promise<string | null> => {
      try {
        const isStored = await storeVCardAvatar(ctx, contact.avatarUri ?? "", personId);
        return isStored ? personId : null;
      } catch (error) {
        ctx.log?.error({ err: error, personId }, "Failed to upload vCard avatar");
        return null;
      }
    },
  );

  const storedIds = stored.filter((id): id is string => id !== null);
  if (storedIds.length === 0) {
    return;
  }

  try {
    await withSyncedWrite(
      ctx,
      async (sw) => {
        for (const personId of storedIds) {
          await setContactHasAvatarSynced(sw, personId, true);
        }
      },
      { timeoutMs: VCARD_IMPORT_TRANSACTION_TIMEOUT_MS },
    );
  } catch (error) {
    // The contacts are committed. An error answer would make the user import them again.
    ctx.log?.error({ err: error, personIds: storedIds }, "Skipped imported vCard photos");
  }
}

/** How a contacts-file commit picks the default group the new contacts join. */
interface CommitVCardImportOptions {
  /**
   * A fixed group, for a caller that owns its own group (the Thunderbird import). It wins over
   * `source`.
   */
  groupKey?: DefaultImportGroupKey;
  /** Contact app of the file. Outlook and Seznam have their own groups, the rest share one. */
  source?: VCardSourceId;
}

export async function commitVCardImport(
  ctx: DomainContext,
  rawImportContacts: VCardPreparedContact[],
  options: CommitVCardImportOptions = {},
): Promise<VCardImportCommitResponse> {
  // The request is client data: cut names and headline to the length the app allows, as a parse does.
  const contacts = rawImportContacts.filter((contact) => contact.isValid).map(clampContactIdentity);
  const skippedCount = rawImportContacts.length - contacts.length;
  const groupKey = options.groupKey ?? toVCardImportGroupKey(options.source);

  if (contacts.length === 0) {
    return {
      importedCount: 0,
      skippedCount,
    };
  }

  const pairs = await insertContacts(ctx, contacts, groupKey);
  await attachAvatars(ctx, pairs);

  if (pairs.length > 0) {
    scheduleMergeRecommendationsRefresh(ctx);
  }

  return {
    importedCount: pairs.length,
    skippedCount,
  };
}
