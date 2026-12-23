import { YEARLESS_DATE_SENTINEL } from "@bondery/schemas";
import { unescapeVCardText } from "#carddav-text.js";
import { dateTypeFromLabel, findLabel, labelText } from "#date-labels.js";
import type { VCard, VCardProperty } from "#model.js";
import { getParameter } from "#parse/property-parsing.js";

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
 * A full date in the extended (`1990-04-23`) or basic (`19900423`) ISO form. vCard 2.1 and 3.0
 * allow both. vCard 4.0 allows the basic form too.
 */
const FULL_DATE_RE = /^(?<year>\d{4})-?(?<month>\d{2})-?(?<day>\d{2})$/u;

/** A recurring date with no year: `--04-23` or `--0423`. */
const YEARLESS_DATE_RE = /^--(?<month>\d{2})-?(?<day>\d{2})$/u;

/** A date-time starts its time part with `T`. Some devices write a space. */
const TIME_SEPARATOR_RE = /[T ]/u;

/** Checks a calendar date: month 1 to 12 and a day that exists in that month and year. */
function isRealCalendarDate(year: number, month: number, day: number): boolean {
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

/**
 * The one reader of a vCard date, for the CardDAV reader and the file reader (ADR 0042).
 *
 * Accepts `YYYY-MM-DD` and `YYYYMMDD`, a time part after `T` (dropped), and the year-less forms
 * `--MM-DD` and `--MMDD`. A date has no year when it has one of those two forms, when its year is
 * `YEARLESS_DATE_SENTINEL` (with or without a parameter, because DAVx5 loses it and Apple omits
 * it), or when the property carries `X-APPLE-OMIT-YEAR`.
 *
 * @param value Date value of a vCard property.
 * @param hasOmitYear True when the property carries `X-APPLE-OMIT-YEAR`.
 * @returns `YYYY-MM-DD`, with `YEARLESS_DATE_SENTINEL` for a date without a year, or null when
 * the value is not a real calendar date.
 */
function readVCardDate(value: string, hasOmitYear: boolean): string | null {
  const [datePart = ""] = value.trim().split(TIME_SEPARATOR_RE);
  const yearless = YEARLESS_DATE_RE.exec(datePart)?.groups;
  const parts = yearless ?? FULL_DATE_RE.exec(datePart)?.groups;
  if (!parts) {
    return null;
  }

  const year =
    yearless || hasOmitYear ? YEARLESS_DATE_SENTINEL : Number.parseInt(parts["year"] ?? "", 10);
  const month = Number.parseInt(parts["month"] ?? "", 10);
  const day = Number.parseInt(parts["day"] ?? "", 10);
  if (!isRealCalendarDate(year, month, day)) {
    return null;
  }

  const pad = (part: number, length: number) => String(part).padStart(length, "0");
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
}

/** Date of a raw property as `YYYY-MM-DD`, or null when it is not a real calendar date. */
function readDateProperty(entry: VCardProperty): string | null {
  return readVCardDate(
    unescapeVCardText(entry.value),
    getParameter(entry, "X-APPLE-OMIT-YEAR") !== undefined,
  );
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

  const normalizedDate = readVCardDate(dateStr, false);
  if (normalizedDate === null) {
    return null;
  }

  return {
    date: normalizedDate,
    note: label,
    type: mapAndroidEventType(typeCode),
  };
}

/**
 * Extracts all important dates from a vCard (birthday, anniversary, X-ABDATE, X-ANDROID-CUSTOM).
 * A date that the card gives twice, such as in ANNIVERSARY and in X-ABDATE, is read once.
 * A date without a year gets `YEARLESS_DATE_SENTINEL`.
 *
 * @param card Parsed vCard
 * @returns Array of important dates or null if none found
 */
export function extractImportantDates(card: VCard): Array<{
  type: "birthday" | "anniversary" | "nameday" | "graduation" | "other";
  date: string;
  note: string | null;
}> | null {
  const dates: Array<{
    type: "birthday" | "anniversary" | "nameday" | "graduation" | "other";
    date: string;
    note: string | null;
  }> = [];

  // An invalid BDAY or ANNIVERSARY value is skipped.
  const birthday = card.birthday
    ? readVCardDate(card.birthday.value, card.birthday.omitYear === true)
    : null;
  if (birthday !== null) {
    dates.push({ date: birthday, note: null, type: "birthday" });
  }

  const anniversary = card.anniversary
    ? readVCardDate(card.anniversary.value, card.anniversary.omitYear === true)
    : null;
  if (anniversary !== null) {
    dates.push({ date: anniversary, note: null, type: "anniversary" });
  }

  // Apple, Google and DAVx5 write a date other than the birthday as X-ABDATE with a label.
  for (const property of card.customProperties) {
    const date = property.name === "X-ABDATE" ? readDateProperty(property) : null;
    if (date !== null) {
      const label = findLabel(card.customProperties, property);
      const { note, type } = dateTypeFromLabel(label ? labelText(label) : null);
      dates.push({ date, note: note || null, type });
    }
  }

  // Extract X-ANDROID-CUSTOM contact_event fields
  const androidDates = card.customProperties
    .filter((prop) => prop.name === "X-ANDROID-CUSTOM")
    .map((prop) => parseAndroidCustomDate(prop))
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  dates.push(...androidDates);

  const unique = [
    ...new Map(
      dates.map((entry) => [JSON.stringify([entry.type, entry.date, entry.note]), entry]),
    ).values(),
  ];
  return unique.length > 0 ? unique : null;
}

export { isRealCalendarDate, readDateProperty, readVCardDate };
