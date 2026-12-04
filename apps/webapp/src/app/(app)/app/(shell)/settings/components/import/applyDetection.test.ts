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

  it("switches to Outlook when an Outlook file is uploaded to another tile", () => {
    assert.deepEqual(applyDetection("other", "outlook"), {
      activeSource: "outlook",
      didSwitch: true,
    });
    assert.deepEqual(applyDetection("google", "outlook"), {
      activeSource: "outlook",
      didSwitch: true,
    });
  });

  it("does not switch when an Outlook tile gets an Outlook file", () => {
    assert.deepEqual(applyDetection("outlook", "outlook"), {
      activeSource: "outlook",
      didSwitch: false,
    });
  });

  it("keeps the Seznam tile when the file has no marker", () => {
    assert.deepEqual(applyDetection("seznam", null), {
      activeSource: "seznam",
      didSwitch: false,
    });
  });

  it("switches away from the Seznam tile when the file is another known app", () => {
    assert.deepEqual(applyDetection("seznam", "google"), {
      activeSource: "google",
      didSwitch: true,
    });
  });

  it("switches from a vCard-only tile to Outlook when the file is an Outlook CSV", () => {
    for (const tile of ["google", "seznam", "samsung", "proton", "apple", "nextcloud"] as const) {
      assert.deepEqual(applyDetection(tile, "outlook"), {
        activeSource: "outlook",
        didSwitch: true,
      });
    }
  });

  it("switches from the Outlook tile to Google when the file is a Google vCard", () => {
    assert.deepEqual(applyDetection("outlook", "google"), {
      activeSource: "google",
      didSwitch: true,
    });
  });

  it("follows a second upload after a switch, so Back to upload does not pin the tile", () => {
    const first = applyDetection("outlook", "google");
    const second = applyDetection(first.activeSource, "outlook");
    assert.deepEqual(second, { activeSource: "outlook", didSwitch: true });
  });
});
