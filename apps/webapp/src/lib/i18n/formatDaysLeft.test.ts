import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatDaysLeft } from "./formatDaysLeft";

describe("formatDaysLeft", () => {
  it("names the near days, then counts days, weeks and months", () => {
    const cases: [number, string][] = [
      [0, "Today"],
      [1, "Tomorrow"],
      [5, "In 5 days"],
      [13, "In 13 days"],
      [14, "In 2 weeks"],
      [59, "In 8 weeks"],
      [60, "In 2 months"],
      [345, "In 11 months"],
    ];
    for (const [days, text] of cases) {
      assert.equal(formatDaysLeft(days, "en-US"), text);
    }
  });

  it("stays below a year for the day before the anniversary", () => {
    assert.equal(formatDaysLeft(365, "en-US"), "In 12 months");
  });

  it("follows the language", () => {
    assert.equal(formatDaysLeft(0, "de-DE"), "Heute");
    assert.equal(formatDaysLeft(5, "cs-CZ"), "Za 5 dní");
  });
});
