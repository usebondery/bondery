import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatImportantDate,
  fromImportantDateIso,
  isYearlessDate,
  toImportantDateIso,
} from "./importantDateUtils";

const DAY_23_PATTERN = /23/u;
const APRIL_PATTERN = /Apr/u;
const ANY_YEAR_PATTERN = /\d{4}/u;
const YEAR_1990_PATTERN = /1990/u;

const CONTEXT = { dateFormat: "locale", locale: "en", timeFormat: "24h" } as const;

describe("mobile important dates without a year (ADR 0042)", () => {
  for (const iso of ["1604-04-23", "1904-04-23"]) {
    it(`shows ${iso} as 23 April`, () => {
      assert.equal(isYearlessDate(iso), true);
      assert.equal(fromImportantDateIso(iso).withoutYear, true);
      const shown = formatImportantDate(iso, CONTEXT);
      assert.match(shown, DAY_23_PATTERN);
      assert.match(shown, APRIL_PATTERN);
      assert.doesNotMatch(shown, ANY_YEAR_PATTERN);
    });
  }

  it("shows the year of a real date", () => {
    assert.match(formatImportantDate("1990-04-23", CONTEXT), YEAR_1990_PATTERN);
  });

  it("stores a date without a year as 1604, including 29 February", () => {
    const iso = toImportantDateIso({ day: 29, month: 2, withoutYear: true, year: 2025 });
    assert.equal(iso, "1604-02-29");
  });
});
