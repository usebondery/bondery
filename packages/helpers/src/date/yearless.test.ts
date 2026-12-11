import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { YEARLESS_DATE_SENTINEL } from "@bondery/schemas";
import {
  applyYearless,
  defaultOmitYearForDateType,
  isYearlessDate,
  shiftDateToYear,
} from "#date/yearless.js";

describe("shiftDateToYear", () => {
  it("keeps 29 February in a leap year", () => {
    const shifted = shiftDateToYear(new Date(2024, 1, 29), YEARLESS_DATE_SENTINEL);
    assert.equal(shifted.getFullYear(), YEARLESS_DATE_SENTINEL);
    assert.equal(shifted.getMonth(), 1);
    assert.equal(shifted.getDate(), 29);
  });

  it("clamps 29 February to 28 February in a common year", () => {
    const shifted = shiftDateToYear(new Date(YEARLESS_DATE_SENTINEL, 1, 29), 2026);
    assert.equal(shifted.getFullYear(), 2026);
    assert.equal(shifted.getMonth(), 1);
    assert.equal(shifted.getDate(), 28);
  });
});

describe("isYearlessDate", () => {
  it("detects the sentinel on a Date and an ISO string", () => {
    assert.equal(isYearlessDate(new Date(YEARLESS_DATE_SENTINEL, 3, 23)), true);
    assert.equal(isYearlessDate("1904-04-23"), true);
    assert.equal(isYearlessDate(new Date(1990, 3, 23)), false);
    assert.equal(isYearlessDate("1990-04-23"), false);
  });
});

describe("defaultOmitYearForDateType", () => {
  it("defaults birthday and nameday to year-less", () => {
    assert.equal(defaultOmitYearForDateType("birthday"), true);
    assert.equal(defaultOmitYearForDateType("nameday"), true);
    assert.equal(defaultOmitYearForDateType("anniversary"), false);
    assert.equal(defaultOmitYearForDateType("graduation"), false);
    assert.equal(defaultOmitYearForDateType("other"), false);
    assert.equal(defaultOmitYearForDateType(null), false);
  });
});

describe("applyYearless", () => {
  it("writes the sentinel year and keeps month and day", () => {
    const next = applyYearless(new Date(1990, 3, 23), true);
    assert.equal(next.getFullYear(), YEARLESS_DATE_SENTINEL);
    assert.equal(next.getMonth(), 3);
    assert.equal(next.getDate(), 23);
  });

  it("round-trips 29 February through the sentinel", () => {
    const yearless = applyYearless(new Date(2024, 1, 29), true);
    assert.equal(yearless.getFullYear(), YEARLESS_DATE_SENTINEL);
    assert.equal(yearless.getMonth(), 1);
    assert.equal(yearless.getDate(), 29);
  });

  it("leaves a dated year unchanged when omitYear is false", () => {
    const original = new Date(1990, 3, 23);
    const next = applyYearless(original, false);
    assert.equal(next.getFullYear(), 1990);
    assert.equal(next.getMonth(), 3);
    assert.equal(next.getDate(), 23);
  });

  it("replaces the sentinel with this year when omitYear is false", () => {
    const next = applyYearless(new Date(YEARLESS_DATE_SENTINEL, 3, 23), false);
    assert.equal(next.getFullYear(), new Date().getFullYear());
    assert.equal(next.getMonth(), 3);
    assert.equal(next.getDate(), 23);
  });
});
