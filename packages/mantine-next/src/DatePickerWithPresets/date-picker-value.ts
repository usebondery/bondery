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

/**
 * The day a preset is matched against, as `YYYY-MM-DD`.
 *
 * Presets are built from today, so they carry this year. A year-less stored day carries the
 * placeholder year (`YEARLESS_DATE_SENTINEL`) and would never match. Move it to this year before the comparison, which is the
 * same day the calendar shows.
 */
function toPresetMatchDay(
  value: Date | string | null | undefined,
  omitYear: boolean,
  today: Date,
): string | null {
  const local = toLocalCalendarDate(value);
  if (!local) {
    return null;
  }
  if (!omitYear) {
    return formatLocalCalendarDate(local);
  }
  return formatLocalCalendarDate(shiftDateToYear(local, today.getFullYear()));
}

export { toPickerDisplayValue, toPresetMatchDay };
