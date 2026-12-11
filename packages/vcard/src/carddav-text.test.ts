import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { stripInvalidVCardChars } from "#carddav-text.js";

const chr = String.fromCharCode;

describe("stripInvalidVCardChars", () => {
  it("drops C0, DEL, and non-characters, and keeps HT, LF, and CR", () => {
    const dirty = `a${chr(1)}\t\n\r${chr(0x7f)}${chr(0xff_fe)}${chr(0xff_ff)}b`;
    assert.equal(stripInvalidVCardChars(dirty), "a\t\n\rb");
  });
});
