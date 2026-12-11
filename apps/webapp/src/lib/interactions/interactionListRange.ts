import { isLocalCalendarDate, toLocalCalendarDateString } from "@bondery/helpers/date";

const isCalendarDate = isLocalCalendarDate;

/** Map a date-picker value to a URL calendar day. Empty clears the param. */
function calendarParamFromPicker(value: Date | string | null): string | undefined {
  if (value === null || value === "") {
    return undefined;
  }
  if (value instanceof Date && Number.isNaN(value.getTime())) {
    return undefined;
  }
  return toLocalCalendarDateString(value) ?? undefined;
}

export {
  formatLocalCalendarDate,
  localCalendarDayEnd,
  localCalendarDayStart,
} from "@bondery/helpers/date";
export { calendarParamFromPicker, isCalendarDate };
