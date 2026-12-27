import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canonicalSocialHandle } from "@bondery/helpers/socials";

describe("extension social handle canonical form", () => {
  it("canonicalises a LinkedIn profile path handle", () => {
    assert.equal(canonicalSocialHandle("linkedin", "Jane-Doe"), "jane-doe");
  });

  it("canonicalises an Instagram username", () => {
    assert.equal(canonicalSocialHandle("instagram", "@Jane.Doe"), "jane.doe");
  });
});
