import { cleanPersonName, extractNameParts, SOCIAL_PLATFORM_URL_DETAILS } from "@bondery/helpers";
import { normalizePhoneParts } from "@bondery/helpers/phone";
import type {
  Contact,
  ContactAddressEntry,
  EmailEntry,
  PhoneEntry,
  PhoneType,
} from "@bondery/schemas";
import type {
  VCard,
  VCardContactDraft,
  VCardPhone,
  VCardProperty,
  VCardTextValue,
} from "#model.js";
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

function splitPhoneUri(
  uri: string,
  defaultCountry: string | null,
): { prefix: string; value: string } {
  const normalized = uri.startsWith(TEL_URI_PREFIX) ? uri.slice(TEL_URI_PREFIX.length) : uri;
  const parsed = normalizePhoneParts("", normalized, { defaultCountry });
  if ("error" in parsed) {
    return { prefix: "", value: normalized.replace(/\D/gu, "") };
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

function pickBestUrl(values: VCardTextValue[]): string | null {
  return values.sort((left, right) => (left.pref ?? 100) - (right.pref ?? 100))[0]?.value ?? null;
}

/** Android `ContactsContract.CommonDataKinds.Event` type codes. */
const ANDROID_EVENT_TYPE_CUSTOM = 0;
const ANDROID_EVENT_TYPE_ANNIVERSARY = 1;
const ANDROID_EVENT_TYPE_OTHER = 2;
const ANDROID_EVENT_TYPE_BIRTHDAY = 3;

/** Fields an Android event value needs: the mime type, the date and the type code. */
const ANDROID_EVENT_MIN_PARTS = 3;

/**
 * Maps Android contact event type codes to Bondery important date types.
 * Android type codes: 0=custom (with label), 1=anniversary, 2=other, 3=birthday
 * Reference: ContactsContract.CommonDataKinds.Event
 *
 * @param typeCode Numeric type from X-ANDROID-CUSTOM field
 * @returns Bondery date type
 */
function mapAndroidEventType(typeCode: number): "birthday" | "anniversary" | "other" {
  switch (typeCode) {
    case ANDROID_EVENT_TYPE_CUSTOM:
      return "other"; // use label field
    case ANDROID_EVENT_TYPE_ANNIVERSARY:
      return "anniversary";
    case ANDROID_EVENT_TYPE_OTHER:
      return "other";
    case ANDROID_EVENT_TYPE_BIRTHDAY:
      return "birthday";
    default:
      return "other";
  }
}

/**
 * Normalizes a vCard date string, handling year-less recurring dates.
 * Year-less dates (--MM-DD) are stored with epoch year 1904.
 *
 * @param dateStr Date string from vCard (YYYY-MM-DD or --MM-DD)
 * @returns Normalized date string (YYYY-MM-DD)
 */
function normalizeVCardDate(dateStr: string): string {
  if (dateStr.startsWith("--")) {
    // Recurring date without year: --MM-DD → 1904-MM-DD
    // Year 1904 is used as a sentinel value (database epoch convention)
    return `1904-${dateStr.slice(2)}`;
  }
  return dateStr;
}

/**
 * Parses X-ANDROID-CUSTOM contact_event property into an important date entry.
 * Format: vnd.android.cursor.item/contact_event;DATE;TYPE;LABEL;...
 *
 * @param property vCard property with X-ANDROID-CUSTOM name
 * @returns Parsed date entry or null if invalid
 */
function parseAndroidCustomDate(property: VCardProperty): {
  type: "birthday" | "anniversary" | "nameday" | "graduation" | "other";
  date: string;
  note: string | null;
} | null {
  const value = property.value.trim();
  if (!value.startsWith("vnd.android.cursor.item/contact_event")) {
    return null;
  }

  const parts = value.split(";");
  if (parts.length < ANDROID_EVENT_MIN_PARTS) {
    return null;
  }

  const dateStr = parts[1]?.trim();
  if (!dateStr || dateStr === "") {
    return null;
  }

  const typeCode = Number.parseInt(parts[2] ?? "1", 10);
  // More explicit handling of empty label field
  const [, , , labelValue] = parts;
  const label = labelValue && labelValue.trim() !== "" ? labelValue.trim() : null;

  try {
    const normalizedDate = normalizeVCardDate(dateStr);
    // Basic validation: check if date can be parsed
    const testDate = new Date(normalizedDate);
    if (Number.isNaN(testDate.getTime())) {
      return null;
    }

    const mappedType = mapAndroidEventType(typeCode);

    return {
      date: normalizedDate,
      note: label,
      type: mappedType,
    };
  } catch {
    return null;
  }
}

/**
 * Extracts all important dates from a vCard (birthday, anniversary, X-ANDROID-CUSTOM).
 * Normalizes year-less dates to use epoch year 1904.
 *
 * @param card Parsed vCard
 * @returns Array of important dates or null if none found
 */
function extractImportantDates(card: VCard): Array<{
  type: "birthday" | "anniversary" | "nameday" | "graduation" | "other";
  date: string;
  note: string | null;
}> | null {
  const dates: Array<{
    type: "birthday" | "anniversary" | "nameday" | "graduation" | "other";
    date: string;
    note: string | null;
  }> = [];

  // Extract standard BDAY field
  if (card.birthday?.value) {
    try {
      const normalizedDate = normalizeVCardDate(card.birthday.value);
      const testDate = new Date(normalizedDate);
      if (!Number.isNaN(testDate.getTime())) {
        dates.push({
          date: normalizedDate,
          note: null,
          type: "birthday",
        });
      }
    } catch {
      // Skip invalid birthday
    }
  }

  // Extract standard ANNIVERSARY field
  if (card.anniversary?.value) {
    try {
      const normalizedDate = normalizeVCardDate(card.anniversary.value);
      const testDate = new Date(normalizedDate);
      if (!Number.isNaN(testDate.getTime())) {
        dates.push({
          date: normalizedDate,
          note: null,
          type: "anniversary",
        });
      }
    } catch {
      // Skip invalid anniversary
    }
  }

  // Extract X-ANDROID-CUSTOM contact_event fields
  const androidDates = card.customProperties
    .filter((prop) => prop.name === "X-ANDROID-CUSTOM")
    .map((prop) => parseAndroidCustomDate(prop))
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  dates.push(...androidDates);

  return dates.length > 0 ? dates : null;
}

/**
 * Maps a Bondery contact into a normalized vCard model.
 *
 * @param contact Contact entity from the shared domain model.
 * @returns Normalized vCard ready for serialization or enrichment.
 */
export function contactToVCard(contact: Contact): VCard {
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

/**
 * Maps a normalized vCard into a contact-shaped draft suitable for import flows.
 *
 * @param card Parsed and normalized vCard.
 * @returns Contact-shaped draft without repository-specific identifiers.
 */
export function vCardToContactDraft(
  card: VCard,
  options?: { defaultCountry?: string | null },
): VCardContactDraft {
  const defaultCountry = options?.defaultCountry ?? null;
  const name = deriveName(card);
  const bestWebsite = pickBestUrl(card.urls);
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
      return {
        addressCity: address.locality[0] ?? null,
        addressCountry: address.country[0] ?? null,
        addressLine1: address.street[0] ?? null,
        addressLine2: address.extended[0] ?? null,
        addressPostalCode: address.postalCode[0] ?? null,
        addressState: address.region[0] ?? null,
        latitude: address.geo?.startsWith(GEO_URI_PREFIX)
          ? Number.parseFloat(address.geo.slice(GEO_URI_PREFIX.length).split(",")[0] ?? "")
          : null,
        longitude: address.geo?.startsWith(GEO_URI_PREFIX)
          ? Number.parseFloat(address.geo.slice(GEO_URI_PREFIX.length).split(",")[1] ?? "")
          : null,
        preferred: normalizePreferred(address.pref),
        type: resolveType(),
        value: [address.street[0], address.locality[0], address.region[0], address.country[0]]
          .filter(Boolean)
          .join(", "),
      };
    }),
    avatarUri: bestPhoto,
    emails: card.emails.map((email) => ({
      preferred: normalizePreferred(email.pref),
      type: mapTextTypeToContactType(email.types),
      value: email.value,
    })),
    facebook:
      imppValues.find((value) => value.startsWith("messenger:"))?.slice("messenger:".length) ??
      null,
    firstName: name.firstName,
    headline,
    importantDates: extractImportantDates(card),
    instagram:
      imppValues.find((value) => value.startsWith("instagram:"))?.slice("instagram:".length) ??
      null,
    language: bestLanguage,
    lastName: name.lastName,
    latitude: geoMatch ? Number.parseFloat(geoMatch[1] ?? "") : null,
    linkedin: imppValues.find((value) => value.includes("linkedin.com/")) ?? null,
    longitude: geoMatch ? Number.parseFloat(geoMatch[2] ?? "") : null,
    middleName: name.middleName,
    notes: bestNote,
    phones: card.phones.map((phone) => {
      const split = splitPhoneUri(phone.uri, defaultCountry);
      return {
        preferred: normalizePreferred(phone.pref),
        prefix: split.prefix,
        type: mapPhoneTypeToContactType(phone.types),
        value: split.value || phone.value,
      };
    }),
    raw: card.raw,
    signal:
      imppValues.find((value) => value.startsWith("signal:"))?.slice("signal:".length) ?? null,
    timezone: card.timezone?.value ?? null,
    website: bestWebsite,
    whatsapp:
      imppValues.find((value) => value.startsWith("whatsapp:"))?.slice("whatsapp:".length) ?? null,
  };
}
