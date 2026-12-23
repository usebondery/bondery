import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeDaysUntilDue,
  computeNextDueDate,
  keepInTouchDueWithoutInteraction,
} from "./keepInTouchConfig.js";

describe("keep-in-touch due without a last interaction", () => {
  it("treats a cadence and no last interaction as due today, not a dated due", () => {
    assert.equal(keepInTouchDueWithoutInteraction(null, 7), true);
    assert.equal(computeNextDueDate(null, 7), null);
  });

  it("does not treat a missing cadence as due without an interaction", () => {
    assert.equal(keepInTouchDueWithoutInteraction(null, null), false);
  });

  it("sorts a person with a cadence and no last interaction first", () => {
    const neverDays = computeDaysUntilDue(null, 7);
    const datedDays = computeDaysUntilDue("2026-01-01T00:00:00.000Z", 7);
    assert.equal(neverDays, Number.NEGATIVE_INFINITY);
    assert.equal(neverDays < datedDays, true);
    assert.equal(Number.isFinite(neverDays), false);
  });

  it("does not mark a dated last interaction as due without an interaction", () => {
    assert.equal(keepInTouchDueWithoutInteraction("2026-05-04T00:00:00.000Z", 7), false);
  });
});
