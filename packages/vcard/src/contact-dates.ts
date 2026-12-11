import type { VCard, VCardProperty } from "#model.js";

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

/**
 * Year used for a date that has no year (database epoch convention). It is a leap year, so
 * `--02-29` stays valid.
 */
const YEARLESS_SENTINEL_YEAR = 1904;

/** Checks a calendar date: month 1 to 12 and a day that exists in that month and year. */
function isRealCalendarDate(year: number, month: number, day: number): boolean {
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

/**
 * Normalizes a vCard date string to `YYYY-MM-DD`.
 *
 * Accepts `YYYY-MM-DD` and `YYYYMMDD`, a time part after `T` (dropped), and the year-less forms
 * `--MM-DD` and `--MMDD`. A year-less date gets the year 1904.
 *
 * @param dateStr Date string from a vCard.
 * @returns The normalized date, or null when the value is not a real calendar date.
 */
function normalizeVCardDate(dateStr: string): string | null {
  const [datePart = ""] = dateStr.trim().split("T");
  const yearless = YEARLESS_DATE_RE.exec(datePart)?.groups;
  const full = FULL_DATE_RE.exec(datePart)?.groups;
  const parts = yearless ?? full;
  if (!parts) {
    return null;
  }

  const year = yearless ? YEARLESS_SENTINEL_YEAR : Number.parseInt(parts["year"] ?? "", 10);
  const month = Number.parseInt(parts["month"] ?? "", 10);
  const day = Number.parseInt(parts["day"] ?? "", 10);
  if (!isRealCalendarDate(year, month, day)) {
    return null;
  }

  const pad = (value: number, length: number) => String(value).padStart(length, "0");
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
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

  const normalizedDate = normalizeVCardDate(dateStr);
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
 * Extracts all important dates from a vCard (birthday, anniversary, X-ANDROID-CUSTOM).
 * Normalizes year-less dates to use epoch year 1904.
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
  const birthday = card.birthday?.value ? normalizeVCardDate(card.birthday.value) : null;
  if (birthday !== null) {
    dates.push({ date: birthday, note: null, type: "birthday" });
  }

  const anniversary = card.anniversary?.value ? normalizeVCardDate(card.anniversary.value) : null;
  if (anniversary !== null) {
    dates.push({ date: anniversary, note: null, type: "anniversary" });
  }

  // Extract X-ANDROID-CUSTOM contact_event fields
  const androidDates = card.customProperties
    .filter((prop) => prop.name === "X-ANDROID-CUSTOM")
    .map((prop) => parseAndroidCustomDate(prop))
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  dates.push(...androidDates);

  return dates.length > 0 ? dates : null;
}

export { isRealCalendarDate };
