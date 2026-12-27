import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { describe, it } from "node:test";
import { looksLikeEmail } from "#contact/looks-like-email.js";
import { parseInstagramUsername } from "#instagram/parseInstagramUsername.js";
import { cleanPersonName, stripNameParentheticals } from "#name/index.js";
import {
  collapsePersonMentionsFromEditor,
  expandPersonMentionsForEditor,
  extractPersonMentionIds,
} from "#notes/personMentionFormat.js";
import { stripTrailingSlashes } from "#text/index.js";

const HOSTILE_LENGTH = 100_000;

/** The old regular expressions took from 1 to more than 12 seconds. The new code takes about 1 ms. */
const MAX_MILLISECONDS = 500;

function hostile(unit: string, end = ""): string {
  return unit.repeat(Math.ceil(HOSTILE_LENGTH / unit.length)) + end;
}

const CASES: [string, () => unknown][] = [
  ["trailing slashes", () => stripTrailingSlashes(hostile("/", "x"))],
  ["email", () => looksLikeEmail(`a@${hostile("a.", "@")}`)],
  ["Instagram username", () => parseInstagramUsername({ username: hostile("_", "x") })],
  ["open parentheses", () => stripNameParentheticals(hostile("("))],
  ["title punctuation", () => cleanPersonName(hostile(".", "x"))],
  ["open mention links", () => collapsePersonMentionsFromEditor(hostile("["))],
  ["mention links without text", () => collapsePersonMentionsFromEditor(hostile("](bp://person/"))],
  ["open mention tokens", () => expandPersonMentionsForEditor(hostile("[[bp:person:"), String)],
  ["mention IDs", () => extractPersonMentionIds(hostile("[[bp:person:[a](bp://person/"))],
];

describe("text helpers on hostile input", () => {
  for (const [name, run] of CASES) {
    it(`handles ${name} in linear time`, () => {
      const start = performance.now();
      run();
      const elapsed = performance.now() - start;
      assert.ok(elapsed < MAX_MILLISECONDS, `took ${Math.round(elapsed)} ms`);
    });
  }
});
