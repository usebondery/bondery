import {
  calendarDayStartInTimeZone,
  formatCalendarDateInTimeZone,
  toLocalCalendarDateString,
} from "@bondery/helpers/date";

/**
 * Converts a date-picker value to an ISO 8601 datetime string required by API
 * `nullableDateTimeSchema` fields (e.g. lastInteraction).
 * The result is the start of the picked day in the user's time zone.
 */
export function datePickerValueToIsoDateTime(
  value: Date | string | null,
  timeZone: string,
): string | null {
  const day = toLocalCalendarDateString(value);
  return day ? calendarDayStartInTimeZone(day, timeZone).toISOString() : null;
}

/**
 * The day a date picker shows for a stored datetime, in the user's time zone.
 * A picker reads only the first ten characters of an ISO string, which is the UTC day.
 */
export function isoDateTimeToDatePickerValue(
  value: string | null | undefined,
  timeZone: string,
): string | null {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : formatCalendarDateInTimeZone(date, timeZone);
}
