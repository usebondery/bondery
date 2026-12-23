/**
 * Yearly occurrences of an important date, and the window in which its reminder is due.
 *
 * Every value is a `YYYY-MM-DD` calendar day. The arithmetic is UTC only, so the process time zone
 * never moves a day. The caller resolves "today" in the user's time zone.
 */
import { isYearlessDate } from "#date/yearless.js";

const MS_PER_DAY = 86_400_000;
const CALENDAR_DAY = /^(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})/u;
const FEBRUARY = 2;
const LEAP_DAY = 29;

interface CalendarDay {
  day: number;
  month: number;
  year: number;
}

interface ReminderWindow {
  /** Whole days from `today` to `occurrence`. 0 means the event is today. */
  daysRemaining: number;
  /** First day the reminder is due: `occurrence` minus `notifyDaysBefore`. */
  notifyOn: string;
  /** Next day on or after `today` on which the date occurs. */
  occurrence: string;
}

/** Reads the first ten characters, so an ISO timestamp gives its calendar day. */
function parseDay(value: string): CalendarDay {
  const groups = CALENDAR_DAY.exec(value)?.groups;
  if (!groups) {
    throw new RangeError(`Expected YYYY-MM-DD, received ${value}`);
  }
  return {
    day: Number(groups["day"]),
    month: Number(groups["month"]),
    year: Number(groups["year"]),
  };
}

function formatDay({ day, month, year }: CalendarDay): string {
  const pad = (part: number, length: number) => String(part).padStart(length, "0");
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
}

function toEpochDay(value: string): number {
  const { day, month, year } = parseDay(value);
  return Date.UTC(year, month - 1, day) / MS_PER_DAY;
}

function fromEpochDay(epochDay: number): string {
  return new Date(epochDay * MS_PER_DAY).toISOString().slice(0, 10);
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** 29 February falls on 28 February in a common year. */
function occurrenceInYear({ day, month }: CalendarDay, year: number): string {
  const isMissingLeapDay = month === FEBRUARY && day === LEAP_DAY && !isLeapYear(year);
  return formatDay({ day: isMissingLeapDay ? LEAP_DAY - 1 : day, month, year });
}

/**
 * The next yearly occurrence of `date` on or after `onOrAfter`.
 * A year-less date repeats every year. A dated one never occurs before its own year.
 */
function nextOccurrence(date: string, onOrAfter: string): string {
  const source = parseDay(date);
  const from = formatDay(parseDay(onOrAfter));
  const fromYear = parseDay(from).year;
  const year = isYearlessDate(date) ? fromYear : Math.max(fromYear, source.year);
  const candidate = occurrenceInYear(source, year);
  return candidate >= from ? candidate : occurrenceInYear(source, year + 1);
}

/** The next occurrence of `date`, the day its reminder opens, and the days left until it. */
function getReminderWindow(date: string, notifyDaysBefore: number, today: string): ReminderWindow {
  const occurrence = nextOccurrence(date, today);
  return {
    daysRemaining: toEpochDay(occurrence) - toEpochDay(today),
    notifyOn: fromEpochDay(toEpochDay(occurrence) - notifyDaysBefore),
    occurrence,
  };
}

/** A reminder is due from its notify day up to and including the event day. */
function isReminderDue(window: ReminderWindow, today: string): boolean {
  return window.notifyOn <= today && today <= window.occurrence;
}

export type { ReminderWindow };
export { getReminderWindow, isReminderDue, nextOccurrence };
