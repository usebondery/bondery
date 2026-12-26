import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MIN_BRIDGE_VERSION } from "#globals/paths.js";
import { isVersionBelow } from "#version/version-utils.js";

const SEMVER_PATTERN = /^\d+\.\d+\.\d+$/u;

describe("min bridge version", () => {
  it("is a 3-part semver the existing version comparator can order", () => {
    assert.match(MIN_BRIDGE_VERSION, SEMVER_PATTERN);
    assert.equal(isVersionBelow("0.0.9", MIN_BRIDGE_VERSION), true);
    assert.equal(isVersionBelow(MIN_BRIDGE_VERSION, MIN_BRIDGE_VERSION), false);
    assert.equal(isVersionBelow("0.1.1", MIN_BRIDGE_VERSION), false);
  });
});
