import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { YEARLESS_DATE_SENTINEL } from "@bondery/schemas";
import {
  getReminderWindow,
  isReminderDue,
  nextOccurrence,
} from "#date/important-date-occurrence.js";

const yearless = (monthDay: string) => `${YEARLESS_DATE_SENTINEL}-${monthDay}`;

describe("nextOccurrence", () => {
  it("repeats a year-less date every year", () => {
    assert.equal(nextOccurrence(yearless("05-10"), "2026-05-01"), "2026-05-10");
    assert.equal(nextOccurrence(yearless("05-10"), "2026-05-11"), "2027-05-10");
  });

  it("repeats a dated 1990 date", () => {
    assert.equal(nextOccurrence("1990-05-10", "2026-05-01"), "2026-05-10");
    assert.equal(nextOccurrence("1990-05-10", "2026-12-31"), "2027-05-10");
  });

  it("returns the same day when the event is today", () => {
    assert.equal(nextOccurrence("1990-05-10", "2026-05-10"), "2026-05-10");
  });

  it("keeps 29 February in a leap year", () => {
    assert.equal(nextOccurrence("1992-02-29", "2028-01-01"), "2028-02-29");
    assert.equal(nextOccurrence(yearless("02-29"), "2028-02-29"), "2028-02-29");
  });

  it("uses 28 February in a common year", () => {
    assert.equal(nextOccurrence("1992-02-29", "2027-01-01"), "2027-02-28");
    assert.equal(nextOccurrence("1992-02-29", "2027-02-28"), "2027-02-28");
    assert.equal(nextOccurrence("1992-02-29", "2027-03-01"), "2028-02-29");
  });

  it("never occurs before the year of a future date", () => {
    assert.equal(nextOccurrence("2030-06-01", "2026-01-01"), "2030-06-01");
  });

  it("reads the calendar day of an ISO timestamp", () => {
    assert.equal(nextOccurrence("1990-05-10T00:00:00.000Z", "2026-01-01"), "2026-05-10");
  });

  it("rejects a value that is not a calendar day", () => {
    assert.throws(() => nextOccurrence("10/05/1990", "2026-01-01"), RangeError);
  });
});

describe("getReminderWindow and isReminderDue", () => {
  it("opens a window across New Year", () => {
    const window = getReminderWindow("1990-01-02", 7, "2026-12-28");
    assert.deepEqual(window, {
      daysRemaining: 5,
      notifyOn: "2026-12-26",
      occurrence: "2027-01-02",
    });
    assert.equal(isReminderDue(window, "2026-12-28"), true);
  });

  it("is not due the day before the window opens", () => {
    const window = getReminderWindow("1990-01-02", 7, "2026-12-25");
    assert.equal(isReminderDue(window, "2026-12-25"), false);
  });

  it("is due on the first day of the window and on the event day", () => {
    assert.equal(
      isReminderDue(getReminderWindow("1990-05-10", 3, "2026-05-07"), "2026-05-07"),
      true,
    );
    const onTheDay = getReminderWindow("1990-05-10", 3, "2026-05-10");
    assert.equal(onTheDay.daysRemaining, 0);
    assert.equal(isReminderDue(onTheDay, "2026-05-10"), true);
  });

  it("is not due for an event that passed", () => {
    const window = getReminderWindow("1990-05-10", 7, "2026-05-11");
    assert.equal(window.occurrence, "2027-05-10");
    assert.equal(isReminderDue(window, "2026-05-11"), false);
  });
});
