/**
 * Builders shared by the contacts-file import readers (vCard, Thunderbird, Outlook) and the commit.
 *
 * Each helper turns one raw value into a piece of a `VCardPreparedContact`. A reader owns its own
 * column names and decides which helper to call. The helpers know nothing about a source.
 */
import { looksLikeEmail } from "@bondery/helpers";
import { normalizePhoneParts } from "@bondery/helpers/phone";
import type { PhoneType, VCardPreparedContact } from "@bondery/schemas";
import { CONTACT_FIELD_MAX_LENGTHS } from "@bondery/schemas";

const MAX_YEAR = 9999;
const MIN_YEAR = 1000;
const MAX_MONTH = 12;
const MAX_DAY = 31;
const YEAR_DIGITS = 4;
const PART_DIGITS = 2;
const HIGH_SURROGATE_MIN = 0xd8_00;
const HIGH_SURROGATE_MAX = 0xdb_ff;

type PreparedAddress = VCardPreparedContact["addresses"][0];
type PreparedEmail = VCardPreparedContact["emails"][0];
type PreparedPhone = VCardPreparedContact["phones"][0];

/** The raw parts of a postal address, as a source file holds them. `null` means an empty cell. */
interface RawAddressParts {
  city: string | null;
  country: string | null;
  line1: string | null;
  line2: string | null;
  postalCode: string | null;
  state: string | null;
}

/**
 * Adds an email when it has the shape of one and is not there yet (compared without case).
 * Only the first email of a contact can be preferred.
 */
function addPreparedEmail(emails: PreparedEmail[], value: string, preferred: boolean): void {
  if (!value || !looksLikeEmail(value)) {
    return;
  }
  const key = value.toLowerCase();
  if (emails.some((email) => email.value.toLowerCase() === key)) {
    return;
  }
  emails.push({ preferred: preferred && emails.length === 0, type: "home", value });
}

/**
 * Splits a raw phone number into calling code and national number.
 *
 * A file import applies the same check as a phone typed by hand, without the convenience that
 * reads bare digits as an international number (`allowBareInternational: false`): a calling code
 * guessed from junk is worse than no phone. A number that fails gives `null`, so the contact keeps
 * no phone instead of a wrong one. An empty cell gives `null` too.
 */
function toPreparedPhone(
  raw: string,
  type: PhoneType,
  preferred: boolean,
  defaultCountry: string | null,
): PreparedPhone | null {
  if (!raw) {
    return null;
  }

  const parsed = normalizePhoneParts("", raw, { allowBareInternational: false, defaultCountry });
  if ("error" in parsed) {
    return null;
  }

  return { preferred, prefix: parsed.prefix, type, value: parsed.value };
}

/** The identity fields of a prepared contact that the app limits when a person types them. */
type PreparedIdentity = Pick<
  VCardPreparedContact,
  "firstName" | "headline" | "lastName" | "middleName"
>;

/** Trims a value and cuts it to `maxLength` UTF-16 units, the unit `z.string().max()` counts. */
function clampText(value: string, maxLength: number): string {
  const trimmed = value.trim();
  if (trimmed.length <= maxLength) {
    return trimmed;
  }

  // Do not leave half of a surrogate pair at the cut.
  const lastKept = trimmed.charCodeAt(maxLength - 1);
  const isHighSurrogate = lastKept >= HIGH_SURROGATE_MIN && lastKept <= HIGH_SURROGATE_MAX;
  return trimmed.slice(0, isHighSurrogate ? maxLength - 1 : maxLength).trimEnd();
}

function clampOptionalText(value: string | null, maxLength: number): string | null {
  return value === null ? null : clampText(value, maxLength) || null;
}

/**
 * Cuts the names and the headline to the length the app allows when a person types them
 * (`CONTACT_FIELD_MAX_LENGTHS`). The database has no length limit and the commit request does not
 * check one, so an over-long value in a file would be stored as it is. Every source calls this once
 * per contact, and the commit calls it again for a request that did not come from a parse.
 */
function clampPreparedIdentity<T extends PreparedIdentity>(contact: T): T {
  return {
    ...contact,
    firstName: clampText(contact.firstName, CONTACT_FIELD_MAX_LENGTHS.firstName),
    headline: clampOptionalText(contact.headline, CONTACT_FIELD_MAX_LENGTHS.headline),
    lastName: clampText(contact.lastName, CONTACT_FIELD_MAX_LENGTHS.lastName),
    middleName: clampOptionalText(contact.middleName, CONTACT_FIELD_MAX_LENGTHS.middleName),
  };
}

/** The address fields that only the geocoder fills. */
type GeocoderAddressField =
  | "addressCountryCode"
  | "addressFormatted"
  | "addressStateCode"
  | "geocodeSource"
  | "timezone"
  | "validity";

/**
 * Completes an address that the geocoder has not seen yet: the geocoder fields stay empty and the
 * validity is `unverifiable`. `enrichPreparedAddresses` fills them later. The vCard reader and the
 * CSV readers both build addresses this way.
 */
function toUngeocodedAddress(
  address: Omit<PreparedAddress, GeocoderAddressField>,
): PreparedAddress {
  return {
    ...address,
    addressCountryCode: null,
    addressFormatted: null,
    addressStateCode: null,
    geocodeSource: null,
    timezone: null,
    validity: "unverifiable",
  };
}

/**
 * Builds an address that the geocoder has not seen yet, or `null` when every part is empty.
 * `enrichPreparedAddresses` fills the coordinates and the validity later.
 */
function toPreparedAddress(
  parts: RawAddressParts,
  type: PreparedAddress["type"],
  preferred: boolean,
): PreparedAddress | null {
  const { city, country, line1, line2, postalCode, state } = parts;
  if (!line1 && !line2 && !city && !state && !postalCode && !country) {
    return null;
  }

  return toUngeocodedAddress({
    addressCity: city,
    addressCountry: country,
    addressLine1: line1,
    addressLine2: line2,
    addressPostalCode: postalCode,
    addressState: state,
    latitude: null,
    longitude: null,
    preferred,
    type,
    value: [line1, city, state, country].filter(Boolean).join(", "),
  });
}

/**
 * Builds a `YYYY-MM-DD` date from year, month and day, or `null` when a part is out of range.
 * The day is checked against 31 only, so a caller that needs a real calendar date must check it.
 */
function toIsoDate(year: string, month: string, day: string): string | null {
  const parsedYear = Number(year);
  const parsedMonth = Number(month);
  const parsedDay = Number(day);
  if (
    !Number.isInteger(parsedYear) ||
    !Number.isInteger(parsedMonth) ||
    !Number.isInteger(parsedDay) ||
    parsedYear < MIN_YEAR ||
    parsedYear > MAX_YEAR ||
    parsedMonth < 1 ||
    parsedMonth > MAX_MONTH ||
    parsedDay < 1 ||
    parsedDay > MAX_DAY
  ) {
    return null;
  }

  return `${String(parsedYear).padStart(YEAR_DIGITS, "0")}-${String(parsedMonth).padStart(PART_DIGITS, "0")}-${String(parsedDay).padStart(PART_DIGITS, "0")}`;
}

export type { PreparedAddress, PreparedEmail, PreparedPhone, RawAddressParts };
export {
  addPreparedEmail,
  clampPreparedIdentity,
  toIsoDate,
  toPreparedAddress,
  toPreparedPhone,
  toUngeocodedAddress,
};
