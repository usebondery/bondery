import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseInstagramProfilePath } from "#instagram/parseInstagramProfilePath.js";

describe("parseInstagramProfilePath", () => {
  it("returns the username of a one-segment path, with or without a trailing slash", () => {
    assert.equal(parseInstagramProfilePath("/mira.example/"), "mira.example");
    assert.equal(parseInstagramProfilePath("/mira.example"), "mira.example");
  });

  it("returns null for section paths", () => {
    for (const section of ["explore", "reels", "stories", "direct", "accounts", "settings"]) {
      assert.equal(parseInstagramProfilePath(`/${section}/`), null, section);
    }
  });

  it("returns null for the root and for deeper paths", () => {
    assert.equal(parseInstagramProfilePath("/"), null);
    assert.equal(parseInstagramProfilePath(""), null);
    assert.equal(parseInstagramProfilePath("/p/abc123/"), null);
    assert.equal(parseInstagramProfilePath("/mira.example/reels/"), null);
  });
});
