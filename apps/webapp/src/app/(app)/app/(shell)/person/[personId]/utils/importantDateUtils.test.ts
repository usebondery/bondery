import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyYearless, formatLocalCalendarDate, toLocalCalendarDate } from "@bondery/helpers/date";
import type { ImportantDate } from "@bondery/schemas";
import { getUrgency, sortByNextOccurrence } from "./importantDateUtils";

const TODAY = "2026-12-30";

function entry(date: string, notifyDaysBefore: number | null = null): ImportantDate {
  return {
    createdAt: "",
    date,
    id: date,
    note: null,
    notifyDaysBefore,
    notifyOn: null,
    personId: "",
    type: "other",
    updatedAt: "",
    userId: "",
  };
}

describe("important date picker year", () => {
  it("stores a year-less birthday as 1604-MM-DD", () => {
    const parsed = toLocalCalendarDate(new Date(2026, 3, 23));
    assert.ok(parsed);
    assert.equal(formatLocalCalendarDate(applyYearless(parsed, true)), "1604-04-23");
  });

  it("restores this year when the year is shown again", () => {
    const parsed = toLocalCalendarDate("1604-04-23");
    assert.ok(parsed);
    const withYear = applyYearless(parsed, false);
    assert.equal(withYear.getFullYear(), new Date().getFullYear());
    assert.equal(formatLocalCalendarDate(withYear), `${new Date().getFullYear()}-04-23`);
  });
});

describe("sortByNextOccurrence", () => {
  it("puts the next date first, across the new year", () => {
    const sorted = sortByNextOccurrence(
      [entry("1990-12-29"), entry("1604-01-04"), entry("2015-12-30")],
      TODAY,
    );
    assert.deepEqual(
      sorted.map(({ daysLeft, occurrence }) => [occurrence, daysLeft]),
      [
        ["2026-12-30", 0],
        ["2027-01-04", 5],
        ["2027-12-29", 364],
      ],
    );
  });

  it("gives the day of the reminder, or null without one", () => {
    const [withReminder, without] = sortByNextOccurrence(
      [entry("1604-01-04", 7), entry("1604-02-01")],
      TODAY,
    );
    assert.equal(withReminder?.reminderOn, "2026-12-28");
    assert.equal(without?.reminderOn, null);
  });

  it("celebrates 29 February on the 28th in a common year", () => {
    const [leapDay] = sortByNextOccurrence([entry("2000-02-29")], TODAY);
    assert.equal(leapDay?.occurrence, "2027-02-28");
  });
});

describe("getUrgency", () => {
  it("gets warmer as the date gets closer", () => {
    assert.deepEqual([0, 1, 7, 8, 30, 31].map(getUrgency), [
      "today",
      "week",
      "week",
      "month",
      "month",
      "later",
    ]);
  });
});
