import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isSettingsSectionId,
  SETTINGS_SECTION_IDS,
  settingsSectionForHash,
} from "./settingsSections.js";

describe("settingsSectionForHash", () => {
  it("sends the hash links of the one-page Settings to the page with their target", () => {
    assert.equal(settingsSectionForHash("#ai-assistants"), "connections");
    assert.equal(settingsSectionForHash("#carddav"), "connections");
    assert.equal(settingsSectionForHash("#api-keys"), "connections");
    assert.equal(settingsSectionForHash("#data-management"), "sources");
    assert.equal(settingsSectionForHash("#product-analytics"), "advanced");
    assert.equal(settingsSectionForHash("#delete-account"), "profile");
  });

  it("returns null for no hash and for an unknown one", () => {
    assert.equal(settingsSectionForHash(""), null);
    assert.equal(settingsSectionForHash("#support"), null);
  });
});

describe("isSettingsSectionId", () => {
  it("accepts each section and rejects anything else", () => {
    for (const id of SETTINGS_SECTION_IDS) {
      assert.equal(isSettingsSectionId(id), true);
    }
    assert.equal(isSettingsSectionId("billing"), false);
    assert.equal(isSettingsSectionId(""), false);
  });
});
