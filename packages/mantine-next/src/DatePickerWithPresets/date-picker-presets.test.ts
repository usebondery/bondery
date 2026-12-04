import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { collectPresetItems } from "#DatePickerWithPresets/date-picker-presets.js";

const PRESET_LABELS = {
  lastMonth: "Last month",
  lastWeek: "Last week",
  lastYear: "Last year",
  today: "Today",
  tomorrow: "Tomorrow",
  yesterday: "Yesterday",
};

const TODAY = new Date(2026, 3, 23);

describe("collectPresetItems", () => {
  it("keeps every preset when the year is omitted and disables last year only", () => {
    const items = collectPresetItems({
      maxDate: undefined,
      minDate: undefined,
      omitYearChecked: true,
      presetLabels: PRESET_LABELS,
      today: TODAY,
    });
    assert.equal(items.length, 6);
    assert.deepEqual(
      items.map((item) => [item.textLabel, item.disabled]),
      [
        ["Last year", true],
        ["Last month", false],
        ["Last week", false],
        ["Yesterday", false],
        ["Today", false],
        ["Tomorrow", false],
      ],
    );
  });

  it("enables last year when the year is required", () => {
    const items = collectPresetItems({
      maxDate: undefined,
      minDate: undefined,
      omitYearChecked: false,
      presetLabels: PRESET_LABELS,
      today: TODAY,
    });
    assert.equal(items.find((item) => item.textLabel === "Last year")?.disabled, false);
  });
});
