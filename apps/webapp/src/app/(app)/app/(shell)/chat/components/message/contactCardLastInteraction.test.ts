import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { contactCardLastInteractionKind } from "./contactCardLastInteraction.js";

describe("contactCardLastInteractionKind", () => {
  it("hides the row when last interaction is absent", () => {
    assert.equal(contactCardLastInteractionKind(undefined), "absent");
  });

  it("shows Never when last interaction is null", () => {
    assert.equal(contactCardLastInteractionKind(null), "never");
  });

  it("shows the date when last interaction is a timestamp", () => {
    assert.equal(contactCardLastInteractionKind("2026-05-04T00:00:00.000Z"), "date");
  });
});
