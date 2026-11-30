import { formatAddressLabel } from "@bondery/helpers";
import type { VCardDialect, VCardPreparedContact, VCardSourceId } from "@bondery/schemas";
import {
  detectVCardSource,
  type ParsedVCard,
  parseVCards,
  vCardToContactDraft,
} from "@bondery/vcard";
import type { UploadFile } from "../../../lib/data/select-fragments.js";
import { getGeocoder } from "../../../lib/integrations/mapy.js";

type PreparedAddress = VCardPreparedContact["addresses"][0];

const GEOCODE_BATCH_SIZE = 5;

/**
 * Geocodes and validates a single address entry.
 *
 * - If the address has both a street and a city, street validation via the geocoder
 *   is REQUIRED. A successful match marks the address `"valid"` and uses the
 *   geocoder's standardised data (street name, postal code, region, etc.) rather
 *   than the vCard's raw values — which may have bad postal codes or non-standard
 *   street numbers.
 * - If street validation fails (geocoder cannot find the address) the address is
 *   marked `"invalid"` and filtered out during the commit step. This avoids saving
 *   addresses whose location cannot be confirmed.
 * - If the address has no street but has a city/region, a city-level geocode fills
 *   coordinates and the address is stored as `"unverifiable"` with lower granularity.
 * - If geocoding fails entirely, the address is returned as-is with `"unverifiable"`.
 */
async function enrichAddress(addr: PreparedAddress): Promise<PreparedAddress> {
  const geocoder = getGeocoder();
  const {
    addressLine1: street,
    addressCity: city,
    addressState: state,
    addressCountry: country,
  } = addr;

  // ── Phase 1: Street validation (required when street is present) ─────────────
  if (street && city) {
    const streetQuery = [street, city, state, country].filter(Boolean).join(", ");
    const streetResult = await geocoder.validateStreet(streetQuery, city);

    if (streetResult) {
      // Geocoder found the address — use its normalised fields instead of the
      // vCard's values (which may have bad postal codes or non-standard numbering).
      const timezone = await geocoder.timezoneForCoordinates(streetResult.lat, streetResult.lon);

      const addressFormatted = formatAddressLabel({
        addressLine1: streetResult.name,
        addressLine2: addr.addressLine2 ?? undefined,
        city: streetResult.city ?? undefined,
        countryCode: streetResult.countryCode ?? undefined,
        postalCode: streetResult.postalCode ?? undefined,
        state: streetResult.state ?? undefined,
      });

      return {
        ...addr,
        addressCity: streetResult.city ?? city,
        addressCountry: streetResult.country ?? country,
        addressCountryCode: streetResult.countryCode,
        addressFormatted,
        addressLine1: streetResult.name || street,
        addressPostalCode: streetResult.postalCode ?? addr.addressPostalCode,
        addressState: streetResult.state ?? state,
        addressStateCode: streetResult.stateCode,
        geocodeSource: "mapy.com",
        latitude: streetResult.lat,
        longitude: streetResult.lon,
        timezone,
        validity: "valid",
      };
    }

    // Street geocoding failed — the address cannot be confirmed; discard it.
    return { ...addr, validity: "invalid" };
  }

  // ── Phase 2: City-level geocode for addresses without a street ───────────────
  // Only fills coordinates and codes; address is stored as unverifiable.
  if (city || state || country) {
    const candidates = [
      [city, country].filter(Boolean).join(", "),
      [state, country].filter(Boolean).join(", "),
    ].filter((s): s is string => Boolean(s) && s.length > 0);

    const seen = new Set<string>();
    for (const candidate of candidates) {
      const key = candidate.trim().toLowerCase();
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);

      const result = await geocoder.cachedGeocodeLocation(candidate);
      if (!result) {
        continue;
      }

      return {
        ...addr,
        addressCity: city ?? result.geo.city,
        addressCountry: country ?? result.geo.country,
        addressCountryCode: result.geo.countryCode,
        addressFormatted: result.geo.formattedLabel,
        addressState: state ?? result.geo.state,
        addressStateCode: result.geo.stateCode,
        geocodeSource: "mapy.com",
        latitude: addr.latitude ?? result.geo.lat,
        longitude: addr.longitude ?? result.geo.lon,
        timezone: result.timezone,
        validity: "unverifiable",
      };
    }
  }

  // Geocode produced no result — return as-is.
  return { ...addr, validity: "unverifiable" };
}

function normalizeString(value: string | null | undefined): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function dialectOf(parsed: ParsedVCard[]): VCardDialect {
  const versions = new Set<string>();
  const encodings = new Set<string>();

  for (const entry of parsed) {
    if (entry.raw.version !== null) {
      versions.add(entry.raw.version);
    }
    for (const property of entry.raw.properties) {
      const encoding = property.parameters.find((parameter) => parameter.name === "ENCODING")
        ?.values[0];
      if (encoding !== undefined && encoding.length > 0) {
        encodings.add(encoding.toLowerCase());
      }
    }
  }

  return {
    encoding: encodings.size === 1 ? (Array.from(encodings)[0] ?? null) : null,
    version: versions.size === 1 ? (Array.from(versions)[0] ?? null) : null,
  };
}

interface ParsedVCardUpload {
  contacts: VCardPreparedContact[];
  detectedSource: VCardSourceId | null;
  dialect: VCardDialect;
}

/**
 * Parses uploaded .vcf files, validates addresses via geocoding, and returns
 * normalized contacts ready for preview and import.
 *
 * Each file may contain one or more vCard entries. Invalid entries (missing first+last name)
 * are flagged but still included so the user can see them in the preview.
 *
 * Address validation runs during parse so the commit step becomes a pure DB insert:
 *  - Addresses where the street geocodes successfully are marked "valid" (city-level
 *    coordinates + confirmed street).
 *  - Addresses without a street, or whose street cannot be confirmed by the geocoder,
 *    are marked "unverifiable" and imported with city-level coordinates (or none).
 *  - No addresses are silently dropped — geocoder coverage gaps should not prevent import.
 *
 * @param files Uploaded .vcf file buffers.
 * @returns Prepared contacts plus the detected source and dialect.
 */
export async function parseVCardUploadResult(
  files: UploadFile[],
  defaultCountry: string | null = null,
): Promise<ParsedVCardUpload> {
  if (files.length === 0) {
    throw new Error("No files uploaded");
  }

  const contacts: VCardPreparedContact[] = [];
  const allParsed: ParsedVCard[] = [];

  for (const file of files) {
    const content = file.content.toString("utf8");
    let parsed: ReturnType<typeof parseVCards>;

    try {
      parsed = parseVCards(content);
    } catch (error) {
      throw new Error(`Failed to parse ${file.fileName}: invalid vCard format`, { cause: error });
    }

    allParsed.push(...parsed);

    for (const entry of parsed) {
      const draft = vCardToContactDraft(entry.card, { defaultCountry });
      const issues: string[] = [];

      const firstName = normalizeString(draft.firstName) ?? "";
      const middleName = normalizeString(draft.middleName);
      const lastName = normalizeString(draft.lastName);

      const hasName = firstName.length > 0 || (lastName?.length ?? 0) > 0;
      if (!hasName) {
        issues.push("Missing first and last name");
      }

      contacts.push({
        addresses: draft.addresses.map((addr) => ({
          ...addr,
          addressCountryCode: null,
          addressFormatted: null,
          addressStateCode: null,
          geocodeSource: null,
          timezone: null,
          validity: "unverifiable" as const,
        })),
        avatarUri: normalizeString(draft.avatarUri),
        emails: draft.emails,
        facebook: normalizeString(draft.facebook),
        firstName,
        headline: normalizeString(draft.headline),
        importantDates: draft.importantDates,
        instagram: normalizeString(draft.instagram),
        issues,
        isValid: hasName,
        lastName: lastName ?? "",
        linkedin: normalizeString(draft.linkedin),
        middleName,
        phones: draft.phones,
        signal: normalizeString(draft.signal),
        tempId: crypto.randomUUID(),
        website: normalizeString(draft.website),
        whatsapp: normalizeString(draft.whatsapp),
      });
    }
  }

  // ── Geocode & validate all addresses ────────────────────────────────────────
  type AddressJob = { contactIndex: number; addressIndex: number };
  const jobs: AddressJob[] = contacts.flatMap((c, ci) =>
    c.addresses.map((_, ai) => ({ addressIndex: ai, contactIndex: ci })),
  );

  for (let i = 0; i < jobs.length; i += GEOCODE_BATCH_SIZE) {
    const batch = jobs.slice(i, i + GEOCODE_BATCH_SIZE);
    await Promise.allSettled(
      batch.map(async ({ contactIndex, addressIndex }) => {
        const contact = contacts[contactIndex];
        const addr = contact?.addresses[addressIndex];
        if (!contact || !addr) {
          return;
        }
        contact.addresses[addressIndex] = await enrichAddress(addr);
      }),
    );
  }

  const detection = detectVCardSource(allParsed);

  return {
    contacts,
    detectedSource: detection.source,
    dialect: dialectOf(allParsed),
  };
}

/** Parses uploaded .vcf files and returns prepared contacts for the import preview. */
export async function parseVCardUpload(
  files: UploadFile[],
  defaultCountry: string | null = null,
): Promise<VCardPreparedContact[]> {
  const { contacts } = await parseVCardUploadResult(files, defaultCountry);
  return contacts;
}
