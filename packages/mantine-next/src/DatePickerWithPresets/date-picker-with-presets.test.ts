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

function render(omitYear?: { checked: boolean }): string {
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
          presetLabels: PRESET_LABELS,
          value: omitYear?.checked
            ? new Date(YEARLESS_DATE_SENTINEL, 3, 23)
            : new Date(2026, 3, 23),
        }),
      ),
    ),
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
});
