import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyDetection } from "./applyDetection.js";

describe("applyDetection", () => {
  it("switches when the detected app differs from the active source", () => {
    assert.deepEqual(applyDetection("proton", "google"), {
      activeSource: "google",
      didSwitch: true,
    });
  });

  it("does not switch when the file matches the active source", () => {
    assert.deepEqual(applyDetection("google", "google"), {
      activeSource: "google",
      didSwitch: false,
    });
  });

  it("does not switch when detection is null", () => {
    assert.deepEqual(applyDetection("proton", null), {
      activeSource: "proton",
      didSwitch: false,
    });
  });

  it("does not switch when detection is other", () => {
    assert.deepEqual(applyDetection("proton", "other"), {
      activeSource: "proton",
      didSwitch: false,
    });
  });

  it("switches the generic importer the same way", () => {
    assert.deepEqual(applyDetection("other", "apple"), {
      activeSource: "apple",
      didSwitch: true,
    });
  });
});
