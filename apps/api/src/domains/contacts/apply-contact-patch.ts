import type { Prisma } from "@bondery/db";
import { normalizePhoneSocialStorage } from "@bondery/helpers/phone";
import type {
  ContactAddressEntry,
  ContactWritableFields,
  EmailEntry,
  PhoneEntry,
} from "@bondery/schemas";
import { parseAddressEntries, replaceContactAddresses } from "../../lib/contacts/addresses.js";
import {
  parseEmailEntries,
  parsePhoneEntries,
  replaceContactEmails,
  replaceContactPhones,
} from "../../lib/contacts/channels.js";
import { upsertContactSocials } from "../../lib/contacts/socials.js";
import { setPersonLocationWithDb } from "../../lib/data/contact-rpc.js";
import { cachedGeocodeLinkedInLocation } from "../../lib/integrations/mapy.js";
import { loadDefaultPhoneCountryForUser } from "../../lib/me/default-phone-country.js";
import { sanitizeNotesHtml } from "../../lib/notes/sanitize-notes-html.js";
import { badRequest } from "../../lib/platform/errors/http-errors.js";
import type { SyncedWrite } from "../../lib/sync/synced-write.js";
import { type DomainContext, DomainError } from "../_shared/context.js";
import { domainDb } from "../_shared/domain-db.js";

type SocialUpdate = Omit<Parameters<typeof upsertContactSocials>[1], "personId">;

/** A validated contact patch: everything `writeContactPatch` needs, with no outside work left. */
type PreparedContactPatch = {
  addresses?: ContactAddressEntry[];
  /** Client coordinates, or the geocoded location. */
  coordinates?: { latitude: number | null; longitude: number | null };
  emails?: EmailEntry[];
  gisPointEwkt?: string | null;
  phones?: PhoneEntry[];
  socials: SocialUpdate[];
  updates: Prisma.PeopleUncheckedUpdateManyInput;
};

const EWKT_NUMBER = "[+-]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:e[+-]?\\d+)?";
/** The only geography text the point column can hold. */
const EWKT_POINT_PATTERN = new RegExp(
  `^\\s*(?:SRID=4326;)?\\s*POINT\\s*\\(\\s*${EWKT_NUMBER}\\s+${EWKT_NUMBER}\\s*\\)\\s*$`,
  "iu",
);

function isValidPosition(latitude: number, longitude: number): boolean {
  return Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;
}

/**
 * Validates, parses and geocodes a patch. It writes no contact table, and every 400 comes from
 * here, so a caller can run it before it opens a transaction.
 */
export async function prepareContactPatch(
  ctx: DomainContext,
  body: ContactWritableFields,
): Promise<PreparedContactPatch> {
  const { user, log } = ctx;
  const db = domainDb(ctx);

  const updates: Prisma.PeopleUncheckedUpdateManyInput = {};
  let gisPointEwkt: string | null | undefined;

  if (body.firstName !== undefined) {
    updates.firstName = body.firstName;
  }
  if (body.middleName !== undefined) {
    updates.middleName = body.middleName;
  }
  if (body.lastName !== undefined) {
    updates.lastName = body.lastName;
  }
  if (body.headline !== undefined) {
    updates.headline = body.headline;
  }
  if (body.location !== undefined) {
    updates.location = body.location;
  }
  if (body.notes !== undefined) {
    // The one write path for contact notes (REST, MCP, chat, extension, create). Never store
    // client HTML as sent: see sanitize-notes-html.ts.
    updates.notes = sanitizeNotesHtml(body.notes);
  }
  if (body.language !== undefined) {
    updates.language = body.language;
  }
  if (body.timezone !== undefined) {
    updates.timezone = body.timezone;
  }
  if (body.gisPoint !== undefined) {
    gisPointEwkt = typeof body.gisPoint === "string" ? body.gisPoint : null;
  }

  const clientProvidesCoords =
    Object.hasOwn(body, "latitude") ||
    Object.hasOwn(body, "longitude") ||
    Object.hasOwn(body, "gisPoint");

  let geocodedLocation: { lat: number; lon: number } | null = null;

  if (body.location && !clientProvidesCoords) {
    try {
      const geocoded = await cachedGeocodeLinkedInLocation(body.location);
      if (geocoded) {
        const { geo, timezone: tz } = geocoded;
        if (geo.formattedLabel) {
          updates.location = geo.formattedLabel;
        }
        geocodedLocation = { lat: geo.lat, lon: geo.lon };
        if (tz && body.timezone === undefined) {
          updates.timezone = tz;
        }
      }
    } catch (error) {
      log?.warn(
        { err: error },
        "[prepareContactPatch] Geocode failed, continuing without coordinates",
      );
    }
  }

  if (body.lastInteraction !== undefined) {
    updates.lastInteraction = body.lastInteraction ? new Date(body.lastInteraction) : null;
    updates.lastInteractionActivityId = null;
  }
  if (typeof body.keepFrequencyDays === "number" && !Number.isInteger(body.keepFrequencyDays)) {
    throw badRequest("keepFrequencyDays must be a whole number", "contact_invalid");
  }
  if (body.keepFrequencyDays !== undefined) {
    updates.keepFrequencyDays = body.keepFrequencyDays;
  }

  const hasLatitudeField = Object.hasOwn(body, "latitude");
  const hasLongitudeField = Object.hasOwn(body, "longitude");

  let coordinates: PreparedContactPatch["coordinates"];

  if (hasLatitudeField || hasLongitudeField) {
    const latitude = body.latitude ?? null;
    const longitude = body.longitude ?? null;

    if ((latitude === null) !== (longitude === null)) {
      throw new DomainError(
        "Both latitude and longitude must be provided together",
        400,
        "contact_location_incomplete",
      );
    }

    if (
      latitude !== null &&
      longitude !== null &&
      (!Number.isFinite(latitude) || !Number.isFinite(longitude))
    ) {
      throw new DomainError("Invalid latitude/longitude values", 400, "contact_location_invalid");
    }
    coordinates = { latitude, longitude };
  } else if (geocodedLocation) {
    if (isValidPosition(geocodedLocation.lat, geocodedLocation.lon)) {
      coordinates = { latitude: geocodedLocation.lat, longitude: geocodedLocation.lon };
    } else {
      log?.warn("[prepareContactPatch] Geocoder returned invalid coordinates");
    }
  }

  if (gisPointEwkt && !EWKT_POINT_PATTERN.test(gisPointEwkt)) {
    throw new DomainError("Invalid latitude/longitude values", 400, "contact_location_invalid");
  }

  const defaultPhoneCountry = await loadDefaultPhoneCountryForUser(db, user.id);

  let nextPhones: PhoneEntry[] | undefined;
  if (body.phones !== undefined) {
    try {
      nextPhones = parsePhoneEntries(body.phones, defaultPhoneCountry);
    } catch (parseError) {
      const message = parseError instanceof Error ? parseError.message : "Invalid phones payload";
      throw badRequest(message, "contact_invalid", parseError);
    }
  }

  let nextEmails: EmailEntry[] | undefined;
  if (body.emails !== undefined) {
    try {
      nextEmails = parseEmailEntries(body.emails);
    } catch (parseError) {
      const message = parseError instanceof Error ? parseError.message : "Invalid emails payload";
      throw badRequest(message, "contact_invalid", parseError);
    }
  }

  let nextAddresses: ContactAddressEntry[] | undefined;
  if (body.addresses !== undefined) {
    try {
      nextAddresses = parseAddressEntries(body.addresses);
    } catch (parseError) {
      const message =
        parseError instanceof Error ? parseError.message : "Invalid addresses payload";
      throw badRequest(message, "contact_invalid", parseError);
    }
  }

  const socials: SocialUpdate[] = [];

  if (body.linkedin !== undefined) {
    socials.push({ handle: body.linkedin, platform: "linkedin" });
  }
  if (body.instagram !== undefined) {
    socials.push({ handle: body.instagram, platform: "instagram" });
  }
  if (body.whatsapp !== undefined) {
    socials.push({
      handle: body.whatsapp
        ? normalizePhoneSocialStorage(body.whatsapp, { defaultCountry: defaultPhoneCountry })
        : body.whatsapp,
      platform: "whatsapp",
    });
  }
  if (body.facebook !== undefined) {
    socials.push({ handle: body.facebook, platform: "facebook" });
  }
  if (body.website !== undefined) {
    socials.push({ handle: body.website, platform: "website" });
  }
  if (body.signal !== undefined) {
    socials.push({
      handle: body.signal
        ? normalizePhoneSocialStorage(body.signal, { defaultCountry: defaultPhoneCountry })
        : body.signal,
      platform: "signal",
    });
  }

  return {
    addresses: nextAddresses,
    coordinates,
    emails: nextEmails,
    gisPointEwkt,
    phones: nextPhones,
    socials,
    updates,
  };
}

/**
 * Writes a prepared patch on the transaction of `sw`, one statement after another, and records
 * every created, changed and deleted row for the sync log.
 */
export async function writeContactPatch(
  sw: SyncedWrite,
  personId: string,
  prepared: PreparedContactPatch,
): Promise<void> {
  const { addresses, coordinates, emails, gisPointEwkt, phones, socials, updates } = prepared;

  if (gisPointEwkt !== undefined) {
    if (gisPointEwkt) {
      await sw.db.$executeRaw`
        UPDATE people
        SET "gisPoint" = ST_GeogFromText(${gisPointEwkt})
        WHERE id = ${personId}::uuid AND user_id = ${sw.userId}::uuid
      `;
    } else {
      await sw.db.$executeRaw`
        UPDATE people
        SET "gisPoint" = NULL
        WHERE id = ${personId}::uuid AND user_id = ${sw.userId}::uuid
      `;
    }
  }

  if (coordinates) {
    await setPersonLocationWithDb(
      sw.db,
      sw.userId,
      personId,
      coordinates.latitude,
      coordinates.longitude,
    );
  }

  // After the raw statements, so `updated_at` is the time of this write and not the start of the
  // transaction: the conflict check of the next edit compares it.
  const updated = await sw.db.people.updateMany({
    data: { ...updates, updatedAt: new Date() },
    where: { id: personId, userId: sw.userId },
  });

  if (updated.count === 0) {
    throw new DomainError("Contact not found", 404, "contact_not_found");
  }
  sw.touch("people", [personId]);

  if (phones !== undefined) {
    await replaceContactPhones(sw, personId, phones);
  }
  if (emails !== undefined) {
    await replaceContactEmails(sw, personId, emails);
  }
  if (addresses !== undefined) {
    await replaceContactAddresses(sw, personId, addresses);
  }
  for (const social of socials) {
    await upsertContactSocials(sw, { ...social, personId });
  }
}

export type { PreparedContactPatch };
