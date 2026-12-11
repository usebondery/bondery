import { toLocalCalendarDate } from "@bondery/helpers/date";

/**
 * Converts a date-picker value to an ISO 8601 datetime string required by API
 * `nullableDateTimeSchema` fields (e.g. lastInteraction).
 */
export function datePickerValueToIsoDateTime(value: Date | string | null): string | null {
  const date = toLocalCalendarDate(value);
  return date ? date.toISOString() : null;
}
