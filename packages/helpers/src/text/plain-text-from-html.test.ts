import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { plainTextFromHtml } from "#text/plain-text-from-html.js";

describe("plainTextFromHtml", () => {
  it("drops tags and keeps the visible text", () => {
    assert.equal(
      plainTextFromHtml("all your <b>data will be permanently deleted</b>."),
      "all your data will be permanently deleted.",
    );
  });

  it("does not treat a quoted > as the end of a tag", () => {
    assert.equal(plainTextFromHtml('<span title="a>b">kept</span>'), "kept");
  });

  it("returns text that has no tag unchanged", () => {
    assert.equal(plainTextFromHtml("plain"), "plain");
  });
});
