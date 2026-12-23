import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { decodeText, detectCharset, encodeText } from "./encoding.mjs";

const UNSUPPORTED_CHARSET = /Cannot write shift_jis/u;

/** `Řehák` in windows-1250: `Ř` is 0xD8 and `á` is 0xE1. The bytes are not valid UTF-8. */
const WINDOWS_1250_BYTES = Uint8Array.from([0xd8, 0x65, 0x68, 0xe1, 0x6b]);

describe("detectCharset", () => {
  it("reads ASCII and valid UTF-8 as utf-8", () => {
    assert.equal(detectCharset(Buffer.from("Plain ASCII", "utf8")), "utf-8");
    assert.equal(detectCharset(Buffer.from("Řehák", "utf8")), "utf-8");
  });

  it("uses the charset a vCard parameter declares", () => {
    const header = Buffer.from("N;CHARSET=windows-1250:Reh", "latin1");
    const bytes = Buffer.concat([header, Buffer.from([0xe1, 0xf8])]);
    assert.equal(detectCharset(bytes), "windows-1250");
  });

  it("falls back to windows-1252 when invalid UTF-8 declares nothing", () => {
    assert.equal(detectCharset(Uint8Array.from([0x4b, 0xe9])), "windows-1252");
  });

  it("falls back when the declared charset is unknown", () => {
    const bytes = Buffer.concat([
      Buffer.from("N;CHARSET=no-such-charset:K", "latin1"),
      Buffer.from([0xe9]),
    ]);
    assert.equal(detectCharset(bytes), "windows-1252");
  });
});

describe("decodeText and encodeText", () => {
  it("round-trips windows-1250 text", () => {
    const text = decodeText(WINDOWS_1250_BYTES, "windows-1250");
    assert.equal(text, "Řehák");
    assert.deepEqual([...encodeText(text, "windows-1250")], [...WINDOWS_1250_BYTES]);
  });

  it("keeps a UTF-8 byte-order mark so a writer can restore it", () => {
    const bytes = Buffer.from("﻿First Name", "utf8");
    const text = decodeText(bytes, "utf-8");
    assert.equal(text.startsWith("﻿"), true);
    assert.deepEqual([...encodeText(text, "utf-8")], [...bytes]);
  });

  it("writes ? for a character the code page lacks", () => {
    assert.deepEqual([...encodeText("a中b", "windows-1250")], [0x61, 0x3f, 0x62]);
  });

  it("refuses a multi-byte charset instead of writing wrong bytes", () => {
    assert.throws(() => encodeText("abc", "shift_jis"), UNSUPPORTED_CHARSET);
  });
});
