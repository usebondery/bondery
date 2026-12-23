import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  calendarDayStartInTimeZone,
  formatCalendarDateInTimeZone,
  formatLocalCalendarDate,
  isLocalCalendarDate,
  localCalendarDayEnd,
  localCalendarDayStart,
  parseLocalCalendarDate,
  toLocalCalendarDate,
  toLocalCalendarDateString,
} from "#date/local-calendar-date.js";

describe("formatLocalCalendarDate", () => {
  it("writes YYYY-MM-DD from local fields", () => {
    assert.equal(formatLocalCalendarDate(new Date(2026, 4, 4, 0, 30, 0)), "2026-05-04");
  });
});

describe("parseLocalCalendarDate", () => {
  it("parses a real day as local midnight", () => {
    const date = parseLocalCalendarDate("2026-06-15");
    assert.ok(date);
    assert.equal(date.getFullYear(), 2026);
    assert.equal(date.getMonth(), 5);
    assert.equal(date.getDate(), 15);
    assert.equal(date.getHours(), 0);
  });

  it("rejects an overflow day", () => {
    assert.equal(parseLocalCalendarDate("2026-02-31"), null);
  });
});

describe("isLocalCalendarDate", () => {
  it("accepts a real day and rejects empty or overflow", () => {
    assert.equal(isLocalCalendarDate("2026-05-04"), true);
    assert.equal(isLocalCalendarDate("2026-02-31"), false);
    assert.equal(isLocalCalendarDate(""), false);
    assert.equal(isLocalCalendarDate(null), false);
  });
});

describe("localCalendarDayStart and localCalendarDayEnd", () => {
  it("span local midnight through local end of that day", () => {
    const start = localCalendarDayStart("2026-06-15");
    const end = localCalendarDayEnd("2026-06-15");
    assert.equal(start.getHours(), 0);
    assert.equal(end.getHours(), 23);
    assert.equal(end.getMilliseconds(), 999);
    assert.ok(end.getTime() >= start.getTime());
  });
});

describe("toLocalCalendarDate", () => {
  it("strips a Date to local midnight", () => {
    const date = toLocalCalendarDate(new Date(2026, 3, 23, 18, 45));
    assert.ok(date);
    assert.equal(date.getFullYear(), 2026);
    assert.equal(date.getMonth(), 3);
    assert.equal(date.getDate(), 23);
    assert.equal(date.getHours(), 0);
  });

  it("reads a YYYY-MM-DD string and an ISO prefix as that calendar day", () => {
    const fromDay = toLocalCalendarDate("2026-04-23");
    const fromIso = toLocalCalendarDate("2026-04-23T00:00:00.000Z");
    assert.ok(fromDay);
    assert.ok(fromIso);
    assert.equal(fromDay.getDate(), 23);
    assert.equal(fromIso.getDate(), 23);
    assert.equal(fromIso.getMonth(), 3);
  });
});

describe("toLocalCalendarDateString", () => {
  it("formats a Date and keeps a valid day prefix", () => {
    assert.equal(toLocalCalendarDateString(new Date(2026, 3, 23)), "2026-04-23");
    assert.equal(toLocalCalendarDateString("2026-04-23T00:00:00.000Z"), "2026-04-23");
    assert.equal(toLocalCalendarDateString("not-a-date"), null);
  });
});

describe("formatCalendarDateInTimeZone", () => {
  const instant = new Date("2026-01-01T04:00:00.000Z");

  it("keeps 1 January in UTC and Prague", () => {
    assert.equal(formatCalendarDateInTimeZone(instant, "UTC"), "2026-01-01");
    assert.equal(formatCalendarDateInTimeZone(instant, "Europe/Prague"), "2026-01-01");
  });

  it("is still 31 December in Los Angeles", () => {
    assert.equal(formatCalendarDateInTimeZone(instant, "America/Los_Angeles"), "2025-12-31");
  });

  it("falls back to UTC when the zone is empty or unknown", () => {
    assert.equal(formatCalendarDateInTimeZone(instant, ""), "2026-01-01");
    assert.equal(formatCalendarDateInTimeZone(instant, "Not/AZone"), "2026-01-01");
  });
});

describe("calendarDayStartInTimeZone", () => {
  const cases = [
    ["UTC", "2026-12-22", "2026-12-22T00:00:00.000Z"],
    ["Europe/Prague", "2026-12-22", "2026-12-21T23:00:00.000Z"],
    ["America/New_York", "2026-12-22", "2026-12-22T05:00:00.000Z"],
    ["Asia/Kolkata", "2026-12-22", "2026-12-21T18:30:00.000Z"],
    ["Pacific/Kiritimati", "2026-12-22", "2026-12-21T10:00:00.000Z"],
    // The clock changes later on these days.
    ["Europe/Prague", "2026-03-29", "2026-03-28T23:00:00.000Z"],
    ["Europe/Prague", "2026-10-25", "2026-10-24T22:00:00.000Z"],
    // Midnight does not exist on this day. The clock goes from 23:59 to 01:00.
    ["America/Santiago", "2026-09-06", "2026-09-06T04:00:00.000Z"],
    ["Not/AZone", "2026-12-22", "2026-12-22T00:00:00.000Z"],
  ] as const;

  for (const [timeZone, day, expected] of cases) {
    it(`starts ${day} in ${timeZone}`, () => {
      const start = calendarDayStartInTimeZone(day, timeZone);
      assert.equal(start.toISOString(), expected);
      assert.equal(formatCalendarDateInTimeZone(start, timeZone), day);
    });
  }

  it("rejects a value that is not a day", () => {
    assert.throws(() => calendarDayStartInTimeZone("2026-02-31", "UTC"));
  });
});
