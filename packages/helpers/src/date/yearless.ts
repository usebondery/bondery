import { YEARLESS_DATE_SENTINEL } from "@bondery/schemas";

const ISO_YEAR_LENGTH = 4;

/**
 * Moves `date` to `year` and keeps the month and day.
 * When that day does not exist in `year` (29 February in a common year), uses the last day of the month.
 */
function shiftDateToYear(date: Date, year: number): Date {
  const month = date.getMonth();
  const shifted = new Date(year, month, date.getDate());
  if (shifted.getMonth() !== month) {
    return new Date(year, month + 1, 0);
  }
  return shifted;
}

function yearOf(value: Date | string): number | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.getFullYear();
  }

  const year = Number.parseInt(value.slice(0, ISO_YEAR_LENGTH), 10);
  return Number.isFinite(year) ? year : null;
}

/** True when the calendar date uses `YEARLESS_DATE_SENTINEL`, so it has no year. */
function isYearlessDate(value: Date | string): boolean {
  return yearOf(value) === YEARLESS_DATE_SENTINEL;
}

/**
 * Birthday and nameday default to a year-less date. Other types keep the year.
 */
function defaultOmitYearForDateType(type: string | null | undefined): boolean {
  return type === "birthday" || type === "nameday";
}

/**
 * Applies or removes the year-less sentinel on a calendar date.
 * When `omitYear` is false and the year is not the sentinel, the date is unchanged.
 * When removing the sentinel, the year becomes this year.
 */
function applyYearless(date: Date, omitYear: boolean): Date {
  if (omitYear) {
    return shiftDateToYear(date, YEARLESS_DATE_SENTINEL);
  }
  if (date.getFullYear() !== YEARLESS_DATE_SENTINEL) {
    return date;
  }
  return shiftDateToYear(date, new Date().getFullYear());
}

export { applyYearless, defaultOmitYearForDateType, isYearlessDate, shiftDateToYear };
