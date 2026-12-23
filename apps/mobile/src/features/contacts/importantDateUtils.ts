import { type DateTimeFormatContext, formatUserDate } from "@bondery/helpers/date";
import { LEGACY_YEARLESS_DATE_SENTINEL, YEARLESS_DATE_SENTINEL } from "@bondery/schemas";
import { buildIntlLocaleTag } from "@bondery/schemas/locale";

/** Characters of the year at the start of an ISO `YYYY-MM-DD` date. */
const ISO_YEAR_LENGTH = 4;

interface ImportantDateWheelValue {
  day: number;
  month: number;
  withoutYear: boolean;
  year: number;
}

/**
 * True for a stored year that means "no year". The local database can still hold the legacy year
 * until the next bootstrap, so both count until release B.
 */
function isYearlessYear(year: number | undefined): boolean {
  return year === YEARLESS_DATE_SENTINEL || year === LEGACY_YEARLESS_DATE_SENTINEL;
}

function isYearlessDate(iso: string): boolean {
  return isYearlessYear(Number.parseInt(iso.slice(0, ISO_YEAR_LENGTH), 10));
}

function daysInMonth(month: number, year: number): number {
  return new Date(year, month, 0).getDate();
}

function clampDay(day: number, month: number, year: number): number {
  const max = daysInMonth(month, year);
  return Math.min(Math.max(day, 1), max);
}

function fromImportantDateIso(iso: string): ImportantDateWheelValue {
  const [yearPart, monthPart, dayPart] = iso.slice(0, 10).split("-").map(Number);
  const withoutYear = isYearlessYear(yearPart);

  return {
    day: dayPart || 1,
    month: monthPart || 1,
    withoutYear,
    year: withoutYear ? new Date().getFullYear() : yearPart || new Date().getFullYear(),
  };
}

function toImportantDateIso(value: ImportantDateWheelValue): string {
  const year = value.withoutYear ? YEARLESS_DATE_SENTINEL : value.year;
  const day = clampDay(value.day, value.month, year);
  const month = String(value.month).padStart(2, "0");
  const dayStr = String(day).padStart(2, "0");

  return `${year}-${month}-${dayStr}`;
}

function resolveDateLocale(language: string): string {
  return buildIntlLocaleTag(language, "24h");
}

function formatImportantDate(iso: string, ctx: DateTimeFormatContext): string {
  const parsed = fromImportantDateIso(iso);
  const date = new Date(
    parsed.withoutYear ? YEARLESS_DATE_SENTINEL : parsed.year,
    parsed.month - 1,
    parsed.day,
  );

  return formatUserDate(
    date,
    { ...ctx, timeZone: undefined },
    parsed.withoutYear ? "monthDay" : "long",
  );
}

function getMonthLabels(locale: string): string[] {
  return Array.from({ length: 12 }, (_, index) =>
    new Date(2000, index, 1).toLocaleDateString(locale, { month: "long" }),
  );
}

function buildYearRange(start = 1900, endOffset = 10): number[] {
  const end = new Date().getFullYear() + endOffset;
  return Array.from({ length: end - start + 1 }, (_, index) => start + index);
}

function defaultWithoutYearForType(type: string | null | undefined): boolean {
  return type === "birthday" || type === "nameday";
}

function createTodayImportantDateIso(withoutYear = false): string {
  const now = new Date();
  return toImportantDateIso({
    day: now.getDate(),
    month: now.getMonth() + 1,
    withoutYear,
    year: now.getFullYear(),
  });
}

function createDefaultWheelValue(
  type: string | null | undefined,
  existingIso?: string | null,
): ImportantDateWheelValue {
  if (existingIso) {
    return fromImportantDateIso(existingIso);
  }

  const now = new Date();
  const withoutYear = defaultWithoutYearForType(type);

  return {
    day: now.getDate(),
    month: now.getMonth() + 1,
    withoutYear,
    year: now.getFullYear(),
  };
}

export type { ImportantDateWheelValue };
export {
  buildYearRange,
  clampDay,
  createDefaultWheelValue,
  createTodayImportantDateIso,
  daysInMonth,
  defaultWithoutYearForType,
  formatImportantDate,
  fromImportantDateIso,
  getMonthLabels,
  isYearlessDate,
  resolveDateLocale,
  toImportantDateIso,
};
