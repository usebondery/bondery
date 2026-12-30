import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { matchesProducedCharacter } from "./producedCharacter.js";

function event(
  key: string,
  extras: { altKey?: boolean; ctrlKey?: boolean; metaKey?: boolean } = {},
) {
  return {
    altKey: extras.altKey ?? false,
    ctrlKey: extras.ctrlKey ?? false,
    key,
    metaKey: extras.metaKey ?? false,
  };
}

describe("matchesProducedCharacter", () => {
  it("matches ? from Shift+/ on a US layout", () => {
    assert.equal(matchesProducedCharacter("?", event("?")), true);
  });

  it("matches ? produced without Shift on a Czech layout", () => {
    assert.equal(matchesProducedCharacter("?", event("?")), true);
  });

  it("does not match the physical slash key", () => {
    assert.equal(matchesProducedCharacter("?", event("/")), false);
  });

  it("does not match when a modifier is held", () => {
    assert.equal(matchesProducedCharacter("?", event("?", { ctrlKey: true })), false);
    assert.equal(matchesProducedCharacter("?", event("?", { metaKey: true })), false);
    assert.equal(matchesProducedCharacter("?", event("?", { altKey: true })), false);
  });
});
