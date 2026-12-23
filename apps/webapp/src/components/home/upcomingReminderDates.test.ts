import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { UpcomingReminder } from "@bondery/schemas";
import { getUpcomingReminderDates } from "./upcomingReminderDates.js";

function reminder(notifyOn: string): UpcomingReminder {
  return {
    importantDate: { date: "1990-08-15", notifyOn },
    occurrenceDate: "2027-08-15",
  } as UpcomingReminder;
}

const now = new Date(2027, 7, 1, 0, 30);

describe("getUpcomingReminderDates", () => {
  it("shows the next occurrence, not the saved year", () => {
    const { eventDate } = getUpcomingReminderDates(reminder("2027-08-08"), now);

    assert.equal(eventDate.toISOString(), "2027-08-15T00:00:00.000Z");
  });

  it("counts from the calendar day of the browser to the notify day", () => {
    assert.equal(getUpcomingReminderDates(reminder("2027-08-08"), now).daysUntilNotification, 7);
    assert.equal(getUpcomingReminderDates(reminder("2027-08-01"), now).daysUntilNotification, 0);
    assert.equal(getUpcomingReminderDates(reminder("2027-07-30"), now).daysUntilNotification, 0);
  });
});
