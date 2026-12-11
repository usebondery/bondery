import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyYearless, formatLocalCalendarDate, toLocalCalendarDate } from "@bondery/helpers/date";

describe("important date picker year", () => {
  it("stores a year-less birthday as 1904-MM-DD", () => {
    const parsed = toLocalCalendarDate(new Date(2026, 3, 23));
    assert.ok(parsed);
    assert.equal(formatLocalCalendarDate(applyYearless(parsed, true)), "1904-04-23");
  });

  it("restores this year when the year is shown again", () => {
    const parsed = toLocalCalendarDate("1904-04-23");
    assert.ok(parsed);
    const withYear = applyYearless(parsed, false);
    assert.equal(withYear.getFullYear(), new Date().getFullYear());
    assert.equal(formatLocalCalendarDate(withYear), `${new Date().getFullYear()}-04-23`);
  });
});
