const LOCAL_CALENDAR_DATE = /^(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})$/u;

/**
 * `YYYY-MM-DD` from the local year, month, and day.
 * Do not use `toISOString()` for a calendar day. That string is UTC.
 */
function formatLocalCalendarDate(date: Date): string {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Parses `YYYY-MM-DD` as local midnight.
 * Overflow days such as `2026-02-31` are null.
 */
function parseLocalCalendarDate(value: string): Date | null {
  const match = LOCAL_CALENDAR_DATE.exec(value);
  if (!match) {
    return null;
  }
  const { groups } = match;
  if (!groups) {
    return null;
  }
  const yearStr = groups["year"];
  const monthStr = groups["month"];
  const dayStr = groups["day"];
  if (!yearStr || !monthStr || !dayStr) {
    return null;
  }
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return date;
}

function isLocalCalendarDate(value: string | null | undefined): value is string {
  return typeof value === "string" && parseLocalCalendarDate(value) !== null;
}

function localCalendarDayStart(value: string): Date {
  const date = parseLocalCalendarDate(value);
  if (!date) {
    throw new Error(`Expected YYYY-MM-DD, received ${value}`);
  }
  return date;
}

function localCalendarDayEnd(value: string): Date {
  const date = parseLocalCalendarDate(value);
  if (!date) {
    throw new Error(`Expected YYYY-MM-DD, received ${value}`);
  }
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);
}

/**
 * Calendar day from a picker value or a stored day.
 * A `Date` uses local year, month, and day.
 * A string uses the first ten characters, so `2026-04-23T00:00:00.000Z` is 23 April.
 */
function toLocalCalendarDate(value: Date | string | null | undefined): Date | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      return null;
    }
    return new Date(value.getFullYear(), value.getMonth(), value.getDate());
  }
  return parseLocalCalendarDate(value.slice(0, 10));
}

function toLocalCalendarDateString(value: Date | string | null | undefined): string | null {
  if (typeof value === "string") {
    const day = value.slice(0, 10);
    return parseLocalCalendarDate(day) ? day : null;
  }
  const date = toLocalCalendarDate(value);
  return date ? formatLocalCalendarDate(date) : null;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const CALENDAR_DATE_IN_ZONE_LOCALE = "en-US-u-ca-gregory-nu-latn";

function calendarDatePartsInTimeZone(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat(CALENDAR_DATE_IN_ZONE_LOCALE, {
    day: "2-digit",
    month: "2-digit",
    timeZone,
    year: "numeric",
  }).formatToParts(date);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;
  if (!year || !month || !day) {
    throw new RangeError(`Incomplete calendar parts for time zone ${timeZone}`);
  }
  return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
}

/**
 * `YYYY-MM-DD` for `date` in an IANA time zone.
 * Use this on the server. `formatLocalCalendarDate` uses the process local zone.
 * An empty or unknown zone falls back to UTC.
 */
function formatCalendarDateInTimeZone(date: Date, timeZone: string): string {
  const zone = timeZone.trim() || "UTC";
  try {
    return calendarDatePartsInTimeZone(date, zone);
  } catch (error) {
    if (zone !== "UTC" && error instanceof RangeError) {
      return calendarDatePartsInTimeZone(date, "UTC");
    }
    throw error;
  }
}

function timeZoneOffsetMs(instantMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat(CALENDAR_DATE_IN_ZONE_LOCALE, {
    day: "numeric",
    hour: "numeric",
    hourCycle: "h23",
    minute: "numeric",
    month: "numeric",
    second: "numeric",
    timeZone,
    year: "numeric",
  }).formatToParts(new Date(instantMs));
  const field = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value);
  const wallClockMs = Date.UTC(
    field("year"),
    field("month") - 1,
    field("day"),
    field("hour"),
    field("minute"),
    field("second"),
  );
  return wallClockMs - instantMs;
}

/**
 * First instant of a `YYYY-MM-DD` day in an IANA time zone.
 * It is the inverse of `formatCalendarDateInTimeZone`. When a clock change skips
 * midnight, the day starts at the first hour that exists.
 * An empty or unknown zone falls back to UTC.
 */
function calendarDayStartInTimeZone(day: string, timeZone: string): Date {
  if (!parseLocalCalendarDate(day)) {
    throw new Error(`Expected YYYY-MM-DD, received ${day}`);
  }
  const utcMidnight = Date.parse(`${day}T00:00:00.000Z`);
  const zone = timeZone.trim() || "UTC";
  try {
    // A clock change can fall near midnight, so try the offsets on both sides of it.
    const starts = [-DAY_MS, DAY_MS]
      .map((shift) => utcMidnight - timeZoneOffsetMs(utcMidnight + shift, zone))
      .sort((left, right) => left - right);
    const start = starts.find(
      (instant) => calendarDatePartsInTimeZone(new Date(instant), zone) === day,
    );
    return new Date(start ?? utcMidnight);
  } catch (error) {
    if (error instanceof RangeError) {
      return new Date(utcMidnight);
    }
    throw error;
  }
}

export {
  calendarDayStartInTimeZone,
  formatCalendarDateInTimeZone,
  formatLocalCalendarDate,
  isLocalCalendarDate,
  localCalendarDayEnd,
  localCalendarDayStart,
  parseLocalCalendarDate,
  toLocalCalendarDate,
  toLocalCalendarDateString,
};
