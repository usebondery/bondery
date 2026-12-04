import {
  formatLocalCalendarDate,
  shiftDateToYear,
  toLocalCalendarDate,
} from "@bondery/helpers/date";

/**
 * When the year is omitted, the calendar must not open in the stored sentinel year.
 * The displayed value uses this year so the selected day stays highlighted.
 */
function toPickerDisplayValue(
  value: Date | string | null | undefined,
  omitYear: boolean,
  today: Date,
): Date | string | null | undefined {
  if (!omitYear || value === null || value === undefined) {
    return value;
  }

  const local = toLocalCalendarDate(value);
  if (!local) {
    return value;
  }

  return formatLocalCalendarDate(shiftDateToYear(local, today.getFullYear()));
}

export { toPickerDisplayValue };
