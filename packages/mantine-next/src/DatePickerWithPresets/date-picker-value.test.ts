import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { YEARLESS_DATE_SENTINEL } from "@bondery/schemas";
import {
  toPickerDisplayValue,
  toPresetMatchDay,
} from "#DatePickerWithPresets/date-picker-value.js";

const TODAY = new Date(2026, 5, 4);

describe("toPickerDisplayValue", () => {
  it("keeps a controlled null empty", () => {
    assert.equal(toPickerDisplayValue(null, false, TODAY), null);
  });

  it("leaves a dated value unchanged when the year is required", () => {
    const value = new Date(1990, 3, 23);
    assert.equal(toPickerDisplayValue(value, false, TODAY), value);
  });

  it("moves a year-less Date to this year so the calendar is not in 1604", () => {
    assert.equal(
      toPickerDisplayValue(new Date(YEARLESS_DATE_SENTINEL, 3, 23), true, TODAY),
      "2026-04-23",
    );
  });

  it("moves a year-less ISO string to this year", () => {
    assert.equal(toPickerDisplayValue("1604-04-23", true, TODAY), "2026-04-23");
  });
});

describe("toPresetMatchDay", () => {
  it("matches a dated value by its own day", () => {
    assert.equal(toPresetMatchDay("2026-06-03", false, TODAY), "2026-06-03");
  });

  it("matches a year-less yesterday as yesterday in this year", () => {
    assert.equal(toPresetMatchDay("1604-06-03", true, TODAY), "2026-06-03");
  });

  it("does not match a day that is not in the preset list", () => {
    assert.equal(toPresetMatchDay("1604-06-01", true, TODAY), "2026-06-01");
  });

  it("is null for an empty value", () => {
    assert.equal(toPresetMatchDay(null, true, TODAY), null);
  });
});
