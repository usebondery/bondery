import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { FeatureAvailability } from "@bondery/schemas/features";
import {
  findFeatureAvailability,
  isFeatureAvailable,
  parseFeaturesResponse,
} from "#features/client.js";

const AVAILABLE: FeatureAvailability = {
  id: "address-lookup",
  reason: "available",
  state: "available",
};
const HIDDEN: FeatureAvailability = {
  id: "billing",
  reason: "operator_disabled",
  state: "disabled",
};

describe("parseFeaturesResponse", () => {
  it("returns the list from a well-formed response", () => {
    const parsed = parseFeaturesResponse({ features: [AVAILABLE, HIDDEN] });
    assert.deepEqual(parsed, [AVAILABLE, HIDDEN]);
  });

  it("returns null for a missing or malformed payload", () => {
    assert.equal(parseFeaturesResponse(null), null);
    assert.equal(parseFeaturesResponse({ features: [{ id: "address-lookup" }] }), null);
    assert.equal(parseFeaturesResponse({ features: [{ ...AVAILABLE, isConfigured: true }] }), null);
  });
});

describe("isFeatureAvailable", () => {
  it("is true for an available feature", () => {
    assert.equal(isFeatureAvailable([AVAILABLE, HIDDEN], "address-lookup"), true);
  });

  it("is false only for an explicit state other than available", () => {
    assert.equal(isFeatureAvailable([AVAILABLE, HIDDEN], "billing"), false);
    for (const state of ["unconfigured", "unlicensed"] as const) {
      assert.equal(isFeatureAvailable([{ ...HIDDEN, state }], "billing"), false);
    }
  });

  it("fails open when the list is missing, empty, or silent about the feature", () => {
    assert.equal(isFeatureAvailable(null, "billing"), true);
    assert.equal(isFeatureAvailable(undefined, "billing"), true);
    assert.equal(isFeatureAvailable([], "billing"), true);
    assert.equal(isFeatureAvailable([AVAILABLE], "billing"), true);
  });
});

describe("findFeatureAvailability", () => {
  it("returns the entry or undefined", () => {
    assert.deepEqual(findFeatureAvailability([AVAILABLE], "address-lookup"), AVAILABLE);
    assert.equal(findFeatureAvailability([AVAILABLE], "billing"), undefined);
  });
});
