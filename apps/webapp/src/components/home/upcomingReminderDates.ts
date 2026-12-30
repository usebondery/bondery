import type { UpcomingReminder } from "@bondery/schemas";

const DAY_IN_MS = 24 * 60 * 60 * 1000;

/** A `YYYY-MM-DD` day as UTC midnight, so that no time zone moves it when it is formatted. */
export function toUtcDay(value: string): Date {
  return new Date(`${value}T00:00:00Z`);
}

/**
 * The days that the Home card shows. `eventDate` is the next occurrence, because
 * `importantDate.date` keeps the year that the user saved.
 */
export function getUpcomingReminderDates(reminder: UpcomingReminder, now: Date) {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const { notifyOn } = reminder.importantDate;
  const daysUntilNotification = notifyOn
    ? Math.max(0, Math.round((toUtcDay(notifyOn).getTime() - today) / DAY_IN_MS))
    : 0;

  return { daysUntilNotification, eventDate: toUtcDay(reminder.occurrenceDate) };
}
