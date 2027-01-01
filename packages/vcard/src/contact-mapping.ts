import {
  applyWebPage,
  cleanPersonName,
  extractNameParts,
  looksLikeEmail,
  parseFullName,
  repairDirectoryName,
  SOCIAL_PLATFORM_URL_DETAILS,
  type WebPageFields,
} from "@bondery/helpers";
import { normalizePhoneParts } from "@bondery/helpers/phone";
import { isUrlOnDomain } from "@bondery/helpers/security/host-match";
import type {
  Contact,
  ContactAddressEntry,
  EmailEntry,
  PhoneEntry,
  PhoneType,
} from "@bondery/schemas";
import { extractImportantDates } from "#contact-dates.js";
import type { VCard, VCardContactDraft, VCardPhone, VCardTextValue } from "#model.js";
import { GEO_URI_PREFIX, TEL_URI_PREFIX } from "#uri-schemes.js";

const PATTERN_5E5C2B_RE = /^\+/u;
const PATTERN_5C732B_RE = /\s+/u;
const GEO_RE = /^geo:(?<group1>[^,]+),(?<group2>.+)$/u;

function normalizePreferred(pref?: number): boolean {
  return pref === 1;
}

function mapTextTypeToContactType(types: string[]): "home" | "work" {
  return types.includes("work") ? "work" : "home";
}

/** vCard `TYPE=cell` is Bondery "mobile"; other phones fall back like emails (work, else home). */
function mapPhoneTypeToContactType(types: string[]): PhoneType {
  return types.includes("cell") ? "mobile" : mapTextTypeToContactType(types);
}

/** Bondery "mobile" is vCard `TYPE=cell`; home and work keep their names. */
function mapContactPhoneTypeToVCardType(type: PhoneType): "cell" | "home" | "work" {
  return type === "mobile" ? "cell" : type;
}

/**
 * Splits a phone URI into calling code and national number, or returns `null` when the number is
 * not valid. An import reads a file the user did not type, so it never guesses a calling code from
 * bare digits (`allowBareInternational: false`) and never keeps a number that fails.
 */
function splitPhoneUri(
  uri: string,
  defaultCountry: string | null,
): { prefix: string; value: string } | null {
  const normalized = uri.startsWith(TEL_URI_PREFIX) ? uri.slice(TEL_URI_PREFIX.length) : uri;
  const parsed = normalizePhoneParts("", normalized, {
    allowBareInternational: false,
    defaultCountry,
  });
  if ("error" in parsed) {
    return null;
  }

  return {
    prefix: parsed.prefix,
    value: parsed.value,
  };
}

function buildStructuredName(contact: Contact) {
  return {
    additionalNames: contact.middleName ? [contact.middleName] : [],
    familyNames: contact.lastName ? [contact.lastName] : [],
    givenNames: contact.firstName ? [contact.firstName] : [],
    honorificPrefixes: [],
    honorificSuffixes: [],
  };
}

function mapPhones(phones: PhoneEntry[] | null): VCardPhone[] {
  if (!phones) {
    return [];
  }

  return phones
    .filter((phone) => phone.value.trim())
    .map((phone) => ({
      pref: phone.preferred ? 1 : undefined,
      types: [mapContactPhoneTypeToVCardType(phone.type), "voice"],
      uri: `tel:${phone.prefix}${phone.value.trim()}`,
      value: `${phone.prefix}${phone.value.trim()}`,
    }));
}

function mapEmails(emails: EmailEntry[] | null): VCardTextValue[] {
  if (!emails) {
    return [];
  }

  return emails
    .filter((email) => email.value.trim())
    .map((email) => ({
      pref: email.preferred ? 1 : undefined,
      types: [email.type],
      value: email.value.trim(),
    }));
}

function mapAddresses(addresses: ContactAddressEntry[] | null) {
  const addressEntries = addresses ?? [];

  return addressEntries.map((address) => {
    const resolveStreet = () => {
      if (address.addressLine1) {
        return [address.addressLine1];
      }
      if (address.value) {
        return [address.value];
      }
      return [];
    };
    return {
      country: address.addressCountry ? [address.addressCountry] : [],
      extended: address.addressLine2 ? [address.addressLine2] : [],
      geo:
        address.latitude !== null && address.longitude !== null
          ? `geo:${address.latitude},${address.longitude}`
          : undefined,
      locality: address.addressCity ? [address.addressCity] : [],
      poBox: [],
      postalCode: address.addressPostalCode ? [address.addressPostalCode] : [],
      region: address.addressState ? [address.addressState] : [],
      street: resolveStreet(),
      types: [address.type],
    };
  });
}

function mapSocialImpp(contact: Contact): VCardTextValue[] {
  const entries: VCardTextValue[] = [];

  if (contact.whatsapp) {
    entries.push({ types: ["home"], value: `whatsapp:${contact.whatsapp}` });
    entries.push({
      types: ["home"],
      value: `https://wa.me/${contact.whatsapp.replace(PATTERN_5E5C2B_RE, "")}`,
    });
  }

  if (contact.signal) {
    entries.push({ types: ["home"], value: `signal:${contact.signal}` });
    entries.push({
      types: ["home"],
      value: `https://signal.me/#p/${contact.signal.replace(PATTERN_5E5C2B_RE, "")}`,
    });
  }

  if (contact.linkedin) {
    const value = contact.linkedin.startsWith("http")
      ? contact.linkedin
      : `${SOCIAL_PLATFORM_URL_DETAILS.linkedin.profileBaseUrl}${contact.linkedin}`;
    entries.push({ types: ["work"], value });
  }

  if (contact.instagram) {
    entries.push({ types: ["home"], value: `instagram:${contact.instagram}` });
    entries.push({
      types: ["home"],
      value: `${SOCIAL_PLATFORM_URL_DETAILS.instagram.profileBaseUrl}${contact.instagram}`,
    });
  }

  if (contact.facebook) {
    entries.push({ types: ["home"], value: `messenger:${contact.facebook}` });
    entries.push({ types: ["home"], value: `https://m.me/${contact.facebook}` });
  }

  return entries;
}

function deriveName(card: VCard): {
  firstName: string;
  middleName: string | null;
  lastName: string | null;
} {
  if (card.name) {
    return {
      firstName: card.name.givenNames[0] ?? "",
      lastName: card.name.familyNames[0] ?? null,
      middleName: card.name.additionalNames[0] ?? null,
    };
  }

  const cleaned = cleanPersonName(card.fullName);
  const parts = cleaned.split(PATTERN_5C732B_RE).filter(Boolean);
  const [firstName] = parts;
  if (firstName === undefined) {
    return { firstName: "", lastName: null, middleName: null };
  }
  if (parts.length === 1) {
    return { firstName, lastName: null, middleName: null };
  }

  const extracted = extractNameParts(parts.slice(1).join(" "));
  return {
    firstName,
    lastName: extracted.lastName || null,
    middleName: extracted.middleName,
  };
}

/**
 * Keeps the first entry for each key. A later duplicate that is preferred makes the kept entry
 * preferred, so a repeated value never loses the preference. The Outlook CSV reader dedupes the
 * same way, so a contact has one copy of a phone or email whatever file it came from.
 */
function dedupeBy<T extends { preferred: boolean }>(items: T[], keyOf: (item: T) => string): T[] {
  const kept = new Map<string, T>();
  for (const item of items) {
    const existing = kept.get(keyOf(item));
    if (existing === undefined) {
      kept.set(keyOf(item), item);
    } else if (item.preferred) {
      existing.preferred = true;
    }
  }
  return [...kept.values()];
}

/** True when the `N` property has a non-empty honorific prefix or suffix. */
function hasTitleAffixes(card: VCard): boolean {
  const { honorificPrefixes = [], honorificSuffixes = [] } = card.name ?? {};
  return [...honorificPrefixes, ...honorificSuffixes].some((affix) => affix.trim() !== "");
}

/**
 * Fixes a staff-directory name: titles in the given slot, the whole name in the family slot.
 * It is an explicit import step. `deriveName` stays a plain reading of the card, and the CardDAV
 * reader does not call this, because a rewritten name would never reach a fixed point.
 */
function repairImportedName(
  card: VCard,
  name: ReturnType<typeof deriveName>,
): ReturnType<typeof deriveName> {
  const repaired = repairDirectoryName({
    displayName: card.fullName,
    firstName: name.firstName,
    hasTitleAffixes: hasTitleAffixes(card),
    lastName: name.lastName ?? "",
    middleName: name.middleName,
  });
  return {
    firstName: repaired.firstName,
    lastName: repaired.lastName || null,
    middleName: repaired.middleName,
  };
}

/**
 * Reads the name of a file that has one name field, such as a Seznam export. The display name
 * (`FN`) is the only field the user typed. Seznam fills `N` by its own rule (the last word is the
 * family name), so `N` is ignored here. An empty display name falls back to the normal reading.
 */
function deriveNameFromFormattedName(card: VCard): ReturnType<typeof deriveName> {
  const parsed = parseFullName(card.fullName);
  if (parsed.firstName === "") {
    return repairImportedName(card, deriveName(card));
  }

  return parsed;
}

/**
 * Files the URLs of a card, best preference first, under LinkedIn, Instagram, Facebook or the
 * website. It is the same step the CSV readers use. A URL that fails the website check a person
 * meets when typing (`web`, `web.`) is dropped.
 */
function readWebPages(values: VCardTextValue[]): WebPageFields {
  const fields: WebPageFields = { facebook: null, instagram: null, linkedin: null, website: null };
  const byPreference = [...values].sort((left, right) => (left.pref ?? 100) - (right.pref ?? 100));
  for (const { value } of byPreference) {
    applyWebPage(fields, value);
  }
  return fields;
}

/**
 * Maps a Bondery contact into a normalized vCard model.
 *
 * @param contact Contact entity from the shared domain model.
 * @returns Normalized vCard ready for serialization or enrichment.
 */
function contactToVCard(contact: Contact): VCard {
  const fullName = [contact.firstName, contact.middleName, contact.lastName]
    .filter(Boolean)
    .join(" ")
    .trim();
  const phoneEntries = Array.isArray(contact.phones) ? (contact.phones as PhoneEntry[]) : null;
  const emailEntries = Array.isArray(contact.emails) ? (contact.emails as EmailEntry[]) : null;
  const addressEntries = Array.isArray(contact.addresses)
    ? (contact.addresses as ContactAddressEntry[])
    : null;

  return {
    addresses: mapAddresses(addressEntries),
    categories: [],
    customProperties: contact.myself ? [{ name: "X-MYSELF", parameters: [], value: "TRUE" }] : [],
    emails: mapEmails(emailEntries),
    fullName,
    geo:
      contact.latitude !== null && contact.longitude !== null
        ? `geo:${contact.latitude},${contact.longitude}`
        : undefined,
    instantMessaging: mapSocialImpp(contact),
    keys: [],
    kind: "individual",
    languages: contact.language ? [{ pref: 1, types: [], value: contact.language }] : [],
    logos: [],
    name: buildStructuredName(contact),
    nicknames: [],
    notes: contact.notes ? [{ types: [], value: contact.notes }] : [],
    organizations: [],
    phones: mapPhones(phoneEntries),
    photos: [],
    productId: "-//BONDERY//NONSGML Bondery v1.0//EN",
    raw: {
      properties: [],
      version: "4.0",
      warnings: [],
    },
    related: contact.myself
      ? [{ types: ["me"], value: `urn:uuid:${contact.id}`, valueType: "uri" }]
      : [],
    revision: contact.updatedAt,
    roles: [],
    sounds: [],
    timezone: contact.timezone ? { value: contact.timezone, valueType: "text" } : undefined,
    titles: contact.headline ? [{ types: [], value: contact.headline }] : [],
    uid: `urn:uuid:${contact.id}`,
    urls: contact.website ? [{ types: ["home"], value: contact.website }] : [],
  };
}

/** The text of one ADR part. A comma inside a street splits it, and the whole street is kept. */
function joinAddressPart(values: string[]): string | null {
  const text = values
    .map((value) => value.trim())
    .filter(Boolean)
    .join(", ");
  return text || null;
}

/** The point of a `geo:` URI, or no point when it is not a place on earth. */
function readGeoPoint(uri: string | undefined): {
  latitude: number | null;
  longitude: number | null;
} {
  const [latitude = Number.NaN, longitude = Number.NaN] = uri?.startsWith(GEO_URI_PREFIX)
    ? uri.slice(GEO_URI_PREFIX.length).split(",").map(Number.parseFloat)
    : [];
  return Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180
    ? { latitude, longitude }
    : { latitude: null, longitude: null };
}

/** Options of `vCardToContactDraft`. */
interface VCardToContactDraftOptions {
  defaultCountry?: string | null;
  /**
   * True when the file has one name field (Seznam). The name then comes from `FN` through
   * `parseFullName`, and `N` is ignored. A one-word name becomes the first name.
   */
  nameFromFormattedName?: boolean;
}

/**
 * Maps a normalized vCard into a contact-shaped draft suitable for import flows.
 * Repairs staff-directory names with `repairDirectoryName`. Do not use it on the CardDAV path.
 *
 * Every value passes the check the app applies to a value typed by hand. A phone, website or email
 * that fails it is dropped, never kept as junk.
 *
 * @param card Parsed and normalized vCard.
 * @param options Default phone country and the one-name-field switch.
 * @returns Contact-shaped draft without repository-specific identifiers.
 */
function vCardToContactDraft(card: VCard, options?: VCardToContactDraftOptions): VCardContactDraft {
  const defaultCountry = options?.defaultCountry ?? null;
  const name = options?.nameFromFormattedName
    ? deriveNameFromFormattedName(card)
    : repairImportedName(card, deriveName(card));
  const web = readWebPages(card.urls);
  const bestPhoto =
    card.photos.sort((left, right) => (left.pref ?? 100) - (right.pref ?? 100))[0]?.uri ?? null;
  const bestNote =
    card.notes.sort((left, right) => (left.pref ?? 100) - (right.pref ?? 100))[0]?.value ?? null;
  const bestTitle =
    card.titles.sort((left, right) => (left.pref ?? 100) - (right.pref ?? 100))[0]?.value ?? null;
  const bestOrg =
    card.organizations.sort((left, right) => (left.pref ?? 100) - (right.pref ?? 100))[0]
      ?.values[0] ?? null;
  const headline = [bestTitle, bestOrg ? `@${bestOrg}` : null].filter(Boolean).join(" ") || null;
  const bestLanguage =
    card.languages.sort((left, right) => (left.pref ?? 100) - (right.pref ?? 100))[0]?.value ??
    null;
  const geoMatch = card.geo?.match(GEO_RE);
  const imppValues = card.instantMessaging.map((entry) => entry.value);
  const emails = dedupeBy(
    card.emails.flatMap((email) => {
      const value = email.value.trim();
      return looksLikeEmail(value)
        ? [
            {
              preferred: normalizePreferred(email.pref),
              type: mapTextTypeToContactType(email.types),
              value,
            },
          ]
        : [];
    }),
    (email) => email.value.toLowerCase(),
  );
  const phones = dedupeBy(
    card.phones.flatMap((phone) => {
      const split = splitPhoneUri(phone.uri, defaultCountry);
      return split === null
        ? []
        : [
            {
              preferred: normalizePreferred(phone.pref),
              prefix: split.prefix,
              type: mapPhoneTypeToContactType(phone.types),
              value: split.value,
            },
          ];
    }),
    (phone) => `${phone.prefix}|${phone.value}`,
  );

  return {
    addresses: card.addresses.map((address) => {
      const resolveType = () => {
        if (address.types.includes("work")) {
          return "work";
        }
        if (address.types.includes("home")) {
          return "home";
        }
        return "other";
      };
      const city = joinAddressPart(address.locality);
      const country = joinAddressPart(address.country);
      const line1 = joinAddressPart(address.street) ?? joinAddressPart(address.poBox);
      const line2 = joinAddressPart(address.extended);
      const postalCode = joinAddressPart(address.postalCode);
      const state = joinAddressPart(address.region);
      return {
        addressCity: city,
        addressCountry: country,
        addressLine1: line1,
        addressLine2: line2,
        addressPostalCode: postalCode,
        addressState: state,
        ...readGeoPoint(address.geo),
        preferred: normalizePreferred(address.pref),
        type: resolveType(),
        value: [line1, line2, city, state, postalCode, country].filter(Boolean).join(", "),
      };
    }),
    avatarUri: bestPhoto,
    emails,
    facebook:
      imppValues.find((value) => value.startsWith("messenger:"))?.slice("messenger:".length) ??
      web.facebook,
    firstName: name.firstName,
    headline,
    importantDates: extractImportantDates(card),
    instagram:
      imppValues.find((value) => value.startsWith("instagram:"))?.slice("instagram:".length) ??
      web.instagram,
    language: bestLanguage,
    lastName: name.lastName,
    latitude: geoMatch ? Number.parseFloat(geoMatch[1] ?? "") : null,
    linkedin:
      imppValues.find((value) =>
        isUrlOnDomain(value, SOCIAL_PLATFORM_URL_DETAILS.linkedin.domain),
      ) ?? web.linkedin,
    longitude: geoMatch ? Number.parseFloat(geoMatch[2] ?? "") : null,
    middleName: name.middleName,
    notes: bestNote,
    phones,
    raw: card.raw,
    signal:
      imppValues.find((value) => value.startsWith("signal:"))?.slice("signal:".length) ?? null,
    timezone: card.timezone?.value ?? null,
    website: web.website,
    whatsapp:
      imppValues.find((value) => value.startsWith("whatsapp:"))?.slice("whatsapp:".length) ?? null,
  };
}

export type { VCardToContactDraftOptions };
export { contactToVCard, vCardToContactDraft };
