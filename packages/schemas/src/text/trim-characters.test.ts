import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  stripTrailingSlashes,
  trimEndCharacters,
  trimStartCharacters,
} from "#text/trim-characters.js";

describe("trim characters", () => {
  it("removes only the characters at the edge", () => {
    assert.equal(trimStartCharacters("__a_b__", "_"), "a_b__");
    assert.equal(trimEndCharacters("__a_b__", "_"), "__a_b");
    assert.equal(trimEndCharacters("MSc.,", ".,"), "MSc");
    assert.equal(trimEndCharacters("___", "_"), "");
    assert.equal(trimStartCharacters("", "_"), "");
  });

  it("strips every trailing slash and keeps the others", () => {
    assert.equal(stripTrailingSlashes("https://example.com/a//"), "https://example.com/a");
    assert.equal(stripTrailingSlashes("https://example.com"), "https://example.com");
    assert.equal(stripTrailingSlashes("///"), "");
  });
});
