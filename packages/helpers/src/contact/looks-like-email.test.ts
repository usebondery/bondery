import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { looksLikeEmail } from "#contact/looks-like-email.js";

describe("looksLikeEmail", () => {
  it("accepts an address shape", () => {
    assert.equal(looksLikeEmail("ada@example.com"), true);
    assert.equal(looksLikeEmail("ada+tag@mail.example.co.uk"), true);
  });

  it("rejects text that is not an address", () => {
    for (const value of ["", "ada", "ada@", "@example.com", "ada@example", "ada @example.com"]) {
      assert.equal(looksLikeEmail(value), false, JSON.stringify(value));
    }
  });

  it("checks the at sign and the dots", () => {
    for (const value of ["a@b@c.com", "a@.com", "a@b.", "a@b.com\n"]) {
      assert.equal(looksLikeEmail(value), false, JSON.stringify(value));
    }
    assert.equal(looksLikeEmail("a@..b"), true);
  });
});
