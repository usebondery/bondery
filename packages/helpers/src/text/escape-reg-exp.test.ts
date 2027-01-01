import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { escapeRegExp } from "#text/escape-reg-exp.js";

const SPECIAL = ".*+?^{}$()|[]\\/-";

describe("escapeRegExp", () => {
  it("matches every special character as plain text, with and without the u flag", () => {
    for (const flags of ["", "u", "v"]) {
      assert.equal(new RegExp(`^${escapeRegExp(SPECIAL)}$`, flags).test(SPECIAL), true);
    }
  });

  it("does not let a dot match another character", () => {
    assert.equal(new RegExp(`^${escapeRegExp("a.b")}$`, "u").test("axb"), false);
  });

  it("keeps a hyphen plain inside a character class", () => {
    const pattern = new RegExp(`^[${escapeRegExp("a-z")}]$`, "u");
    assert.equal(pattern.test("-"), true);
    assert.equal(pattern.test("m"), false);
  });
});
