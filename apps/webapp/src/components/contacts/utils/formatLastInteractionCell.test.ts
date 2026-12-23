import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatLastInteractionCell } from "./formatLastInteractionCell.js";

describe("formatLastInteractionCell", () => {
  const formatDate = (date: Date) => date.toISOString();

  it("shows Never, dimmed, when last interaction is null", () => {
    assert.deepEqual(formatLastInteractionCell(null, formatDate, "Never"), {
      dimmed: true,
      text: "Never",
    });
  });

  it("formats a known last interaction date", () => {
    const iso = "2026-05-04T00:00:00.000Z";
    assert.deepEqual(formatLastInteractionCell(iso, formatDate, "Never"), {
      dimmed: false,
      text: iso,
    });
  });
});
