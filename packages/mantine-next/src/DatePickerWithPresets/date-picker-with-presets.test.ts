import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { YEARLESS_DATE_SENTINEL } from "@bondery/schemas";
import { MantineProvider } from "@mantine/core";
import { DatesProvider } from "@mantine/dates";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DatePickerWithPresets } from "#DatePickerWithPresets/DatePickerWithPresets.js";

const PRESET_LABELS = {
  lastMonth: "Last month",
  lastWeek: "Last week",
  lastYear: "Last year",
  today: "Today",
  tomorrow: "Tomorrow",
  yesterday: "Yesterday",
};

const DAY_A = new Date(2026, 3, 23);

function renderPicker(value: Date | null, omitYear?: { checked: boolean }): string {
  return renderToStaticMarkup(
    createElement(
      MantineProvider,
      null,
      createElement(
        DatesProvider,
        { settings: { locale: "en" } },
        createElement(DatePickerWithPresets, {
          omitYear: omitYear
            ? {
                checked: omitYear.checked,
                label: "Without year",
                onChange: () => undefined,
              }
            : undefined,
          placeholder: "Never",
          presetLabels: PRESET_LABELS,
          value,
        }),
      ),
    ),
  );
}

function render(omitYear?: { checked: boolean }): string {
  return renderPicker(
    omitYear?.checked ? new Date(YEARLESS_DATE_SENTINEL, 3, 23) : DAY_A,
    omitYear,
  );
}

describe("date picker with presets", () => {
  it("renders a closed picker without the without-year checkbox", () => {
    const html = render({ checked: true });
    assert.equal(html.includes("Without year"), false);
    assert.equal(html.includes("button"), true);
  });

  it("renders a year-required picker", () => {
    const html = render();
    assert.equal(html.includes("button"), true);
  });

  it("shows an empty value after null, day A, and null again", () => {
    const empty = renderPicker(null);
    assert.equal(empty.includes("Never"), true);
    assert.equal(empty.includes("2026-04-23"), false);

    const picked = renderPicker(DAY_A);
    assert.equal(picked.includes("2026-04-23"), true);

    const cleared = renderPicker(null);
    assert.equal(cleared.includes("Never"), true);
    assert.equal(cleared.includes("2026-04-23"), false);
  });
});
