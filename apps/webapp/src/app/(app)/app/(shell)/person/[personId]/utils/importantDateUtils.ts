import { getReminderWindow } from "@bondery/helpers/date";
import type { ImportantDate, ImportantDateType } from "@bondery/schemas";

const DAYS_PER_WEEK = 7;
const DAYS_PER_MONTH = 30;

export type ImportantDateUrgency = "later" | "month" | "today" | "week";

/** What the form collects. The API fills in the rest. */
export interface ImportantDateFormValues {
  /** `YYYY-MM-DD`, with the year-less year when the user does not know it. */
  date: string;
  note: string | null;
  notifyDaysBefore: 1 | 3 | 7 | null;
  type: ImportantDateType;
}

export interface UpcomingImportantDate {
  daysLeft: number;
  entry: ImportantDate;
  /** The next day on which the date occurs, as `YYYY-MM-DD`. */
  occurrence: string;
  /** The day of the reminder for that occurrence. Null when there is none. */
  reminderOn: string | null;
}

export function parseNotifyValue(value: string | null): 1 | 3 | 7 | null {
  if (value === "1" || value === "3" || value === "7") {
    return Number(value) as 1 | 3 | 7;
  }

  return null;
}

/** A person has one birthday and one name day. The other types can repeat. */
export function isUniqueDateType(type: ImportantDateType): boolean {
  return type === "birthday" || type === "nameday";
}

/** Sorts by the next occurrence on or after `today`, which is `YYYY-MM-DD` in the user's time zone. */
export function sortByNextOccurrence(
  dates: readonly ImportantDate[],
  today: string,
): UpcomingImportantDate[] {
  return dates
    .map((entry) => {
      const window = getReminderWindow(entry.date, entry.notifyDaysBefore ?? 0, today);
      return {
        daysLeft: window.daysRemaining,
        entry,
        occurrence: window.occurrence,
        reminderOn: entry.notifyDaysBefore ? window.notifyOn : null,
      };
    })
    .toSorted((first, second) => first.daysLeft - second.daysLeft);
}

export function getUrgency(daysLeft: number): ImportantDateUrgency {
  if (daysLeft === 0) {
    return "today";
  }
  if (daysLeft <= DAYS_PER_WEEK) {
    return "week";
  }
  return daysLeft <= DAYS_PER_MONTH ? "month" : "later";
}
