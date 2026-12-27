/**
 * Turns the projection of a device card into the inputs of the contact domain functions.
 *
 * A card is lossy on purpose (ADR 0036): it holds no coordinates, no reminder settings and no
 * notes. A group the device changed replaces the whole group in Bondery, so the mapper reuses
 * the stored rows that match a device entry and keeps what the card cannot carry.
 */
import { formatAddressLabel } from "@bondery/helpers";
import { parsePhoneParts } from "@bondery/helpers/phone";
import { canonicalSocialHandle } from "@bondery/helpers/socials";
import type {
  ContactAddressEntry,
  ContactAddressType,
  ContactWritableFields,
  EmailEntry,
  ImportantDateType,
  PhoneEntry,
} from "@bondery/schemas";
import { upgradeLegacyYearlessDate, YEARLESS_DATE_SENTINEL } from "@bondery/schemas";
import { type CardAddress, type CardProjection, joinHeadline } from "@bondery/vcard";
import type { ReplaceImportantDateInput } from "../../domains/contacts/important-dates.js";
import { clampContactIdentity } from "../contacts/clamp-identity.js";
import type { MergedFieldGroup } from "./merge.js";

/** First name of a card that has no name, no email, no organization and no phone number. */
const UNNAMED_CONTACT = "Unnamed";

const YEARLESS_DATE_RE = /^--(?<group1>\d{2})-(?<group2>\d{2})$/u;

/** Raised when the card holds a value Bondery cannot store. The route answers 400. */
class DeviceCardValueError extends Error {
  readonly code = "invalid_phone";

  constructor(message: string) {
    super(message);
    this.name = "DeviceCardValueError";
  }
}

/** A stored important date, read to keep its reminder setting across a device edit. */
interface ExistingDate {
  /** `YYYY-MM-DD`. */
  date: string;
  id: string;
  note: string | null;
  notifyDaysBefore: number | null;
  type: string;
}

interface DevicePatchInput {
  /** ISO country of the user, for phone numbers without a country code. */
  defaultCountry: string | null;
  /** Rows stored now. Used to keep coordinates and reminder settings. Empty for a new person. */
  existing: { addresses: ContactAddressEntry[]; dates: ExistingDate[] };
  /** Groups to write. */
  groups: ReadonlySet<MergedFieldGroup>;
  /** Projection of the device card. */
  projection: CardProjection;
}

interface DevicePatch {
  /** Present when the dates group is written. Replaces every important date. */
  dates?: ReplaceImportantDateInput[];
  /** Contact fields for `createContact` or `updateContact`. */
  patch: ContactWritableFields;
}

/** The name a person needs. `firstName` is required, so an empty name falls back to a channel. */
function nameFields(projection: CardProjection) {
  const { first, last, middle } = projection.name;
  if (first) {
    return { firstName: first, lastName: last || null, middleName: middle || null };
  }
  const [head, ...rest] = [middle, last].filter(Boolean);
  if (head) {
    return { firstName: head, lastName: rest[0] ?? null, middleName: null };
  }
  const fallback =
    projection.emails[0]?.value ??
    projection.headline.org ??
    projection.headline.title ??
    projection.phones[0]?.value ??
    UNNAMED_CONTACT;
  return { firstName: fallback, lastName: null, middleName: null };
}

function phoneEntries(projection: CardProjection, defaultCountry: string | null): PhoneEntry[] {
  return projection.phones.map((phone) => {
    const parts = parsePhoneParts("", phone.value, defaultCountry);
    if (!parts) {
      throw new DeviceCardValueError("The card holds a phone number that Bondery cannot read.");
    }
    return {
      preferred: phone.preferred,
      prefix: parts.dialCode,
      type: phone.type,
      value: parts.number,
    };
  });
}

function emailEntries(projection: CardProjection): EmailEntry[] {
  return projection.emails.map((email) => ({
    preferred: email.preferred,
    type: email.type,
    value: email.value,
  }));
}

function addressKey(
  address: Pick<CardAddress, "city" | "country" | "line1" | "line2" | "postalCode" | "state">,
): string {
  return [
    address.line1,
    address.line2,
    address.city,
    address.state,
    address.postalCode,
    address.country,
  ]
    .map((part) => part.replace(/[\r\n]+/gu, " ").trim())
    .join("\u0000");
}

function granularityOf(address: CardAddress): ContactAddressEntry["addressGranularity"] {
  if (address.line1 || address.line2) {
    return "address";
  }
  if (address.city || address.postalCode) {
    return "city";
  }
  return address.state ? "state" : "country";
}

/**
 * Addresses of the device card. A device address that matches a stored one by its text keeps
 * the stored row, with its coordinates, time zone and geocode state. Only the type and label
 * come from the device. Any other address is new and has no coordinates.
 */
function addressEntries(
  projection: CardProjection,
  existing: ContactAddressEntry[],
): ContactAddressEntry[] {
  const unmatched = [...existing];
  return projection.addresses.map((address) => {
    const type: ContactAddressType = address.type;
    const label = address.label || null;
    const matchIndex = unmatched.findIndex(
      (candidate) =>
        addressKey({
          city: candidate.addressCity ?? "",
          country: candidate.addressCountry ?? "",
          line1: candidate.addressLine1 ?? "",
          line2: candidate.addressLine2 ?? "",
          postalCode: candidate.addressPostalCode ?? "",
          state: candidate.addressState ?? "",
        }) === addressKey(address),
    );
    const [stored] = matchIndex === -1 ? [] : unmatched.splice(matchIndex, 1);
    if (stored) {
      return { ...stored, label, type };
    }
    return {
      addressCity: address.city || null,
      addressCountry: address.country || null,
      addressCountryCode: null,
      addressFormatted: null,
      addressGeocodeSource: null,
      addressGranularity: granularityOf(address),
      addressLine1: address.line1 || null,
      addressLine2: address.line2 || null,
      addressPostalCode: address.postalCode || null,
      addressState: address.state || null,
      addressStateCode: null,
      geocodeConfidence: null,
      label,
      latitude: null,
      longitude: null,
      timezone: null,
      type,
      value: formatAddressLabel({
        addressLine1: address.line1,
        addressLine2: address.line2,
        city: address.city,
        countryCode: address.country,
        postalCode: address.postalCode,
        state: address.state,
      }),
    };
  });
}

/** Bondery keeps one handle per platform, so the first entry of a platform wins. */
function canonicalCardHandle(platform: string, handle: string | null): string | null {
  if (!handle) {
    return null;
  }
  return canonicalSocialHandle(platform, handle);
}

function socialFields(projection: CardProjection) {
  const profile = (platform: "facebook" | "instagram" | "linkedin") =>
    canonicalCardHandle(
      platform,
      projection.socialProfiles.find((entry) => entry.platform === platform)?.handle ?? null,
    );
  const messenger = (platform: "signal" | "whatsapp") =>
    canonicalCardHandle(
      platform,
      projection.messengers.find((entry) => entry.platform === platform)?.handle ?? null,
    );
  return {
    facebook: profile("facebook"),
    instagram: profile("instagram"),
    linkedin: profile("linkedin"),
    signal: messenger("signal"),
    website: canonicalCardHandle("website", projection.websites[0] ?? null),
    whatsapp: messenger("whatsapp"),
  };
}

function toStoredDate(date: string): string {
  const yearless = YEARLESS_DATE_RE.exec(date);
  return yearless
    ? `${YEARLESS_DATE_SENTINEL}-${yearless[1]}-${yearless[2]}`
    : upgradeLegacyYearlessDate(date);
}

/**
 * Important dates of the device card. A date that matches a stored one by type, day and note
 * keeps its id and its reminder setting, which the card cannot carry.
 */
function dateEntries(
  projection: CardProjection,
  existing: ExistingDate[],
): ReplaceImportantDateInput[] {
  const unmatched = [...existing];
  const seen = new Set<string>();
  const entries: ReplaceImportantDateInput[] = [];

  const deviceDates = [
    ...(projection.birthday
      ? [{ date: projection.birthday, note: "", type: "birthday" as ImportantDateType }]
      : []),
    ...projection.otherDates,
  ];
  for (const entry of deviceDates) {
    const date = toStoredDate(entry.date);
    const note = entry.note || null;
    const key = `${entry.type}|${date}|${note ?? ""}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);

    const matchIndex = unmatched.findIndex(
      (candidate) =>
        candidate.type === entry.type &&
        candidate.date === date &&
        (candidate.note ?? "") === (note ?? ""),
    );
    const [stored] = matchIndex === -1 ? [] : unmatched.splice(matchIndex, 1);
    entries.push({
      date,
      ...(stored ? { id: stored.id, notifyDaysBefore: stored.notifyDaysBefore } : {}),
      note,
      type: entry.type,
    });
  }
  return entries;
}

/**
 * Maps the groups a device changed to domain inputs.
 *
 * @throws DeviceCardValueError When a phone number cannot be read.
 */
function buildDevicePatch(input: DevicePatchInput): DevicePatch {
  const { defaultCountry, existing, groups, projection } = input;
  const patch: ContactWritableFields = {};

  if (groups.has("name")) {
    Object.assign(patch, clampContactIdentity(nameFields(projection)));
  }
  if (groups.has("headline")) {
    const { org, title } = projection.headline;
    Object.assign(patch, clampContactIdentity({ headline: joinHeadline(title, org) }));
  }
  if (groups.has("phones")) {
    patch.phones = phoneEntries(projection, defaultCountry);
  }
  if (groups.has("emails")) {
    patch.emails = emailEntries(projection);
  }
  if (groups.has("addresses")) {
    patch.addresses = addressEntries(projection, existing.addresses);
  }
  if (groups.has("websitesAndSocials")) {
    Object.assign(patch, socialFields(projection));
  }
  if (groups.has("timezone")) {
    patch.timezone = projection.timezone;
  }
  if (groups.has("language")) {
    patch.language = projection.language;
  }

  return groups.has("dates")
    ? { dates: dateEntries(projection, existing.dates), patch }
    : { patch };
}

export type { DevicePatch, DevicePatchInput, ExistingDate };
export { buildDevicePatch, DeviceCardValueError };
