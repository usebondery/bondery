import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";
import { fixturePath } from "@bondery/test-fixtures/fixtures";
import {
  decodeContactFileBytes,
  legacyCharsetForCountry,
} from "#contact-file/decode-contact-file-bytes.js";

const NON_ASCII_RE = /\P{ASCII}/u;
const REPLACEMENT_CHARACTER = "�";

/** `Řehoř;Žťák` in windows-1250. In windows-1252 the same bytes read as `Øehoø;Žťák` with controls. */
const WINDOWS_1250_BYTES = [0xd8, 0x65, 0x68, 0x6f, 0xf8, 0x3b, 0x8e, 0x9d, 0xe1, 0x6b] as const;
const WINDOWS_1250_TEXT = "Řehoř;Žťák";

/** A CSV with no BOM and no `CHARSET=`, as a Czech Excel saves it. */
function windows1250Csv(): Uint8Array {
  return Buffer.concat([
    Buffer.from("Last Name;First Name\r\n", "latin1"),
    Buffer.from(WINDOWS_1250_BYTES),
    Buffer.from("\r\n", "latin1"),
  ]);
}

async function readFixture(relativePath: string): Promise<Uint8Array> {
  return new Uint8Array(await readFile(fixturePath(relativePath)));
}

function utf16le(text: string, withBom: boolean): Uint8Array {
  const body = Buffer.from(text, "utf16le");
  return withBom ? Buffer.concat([Buffer.from([0xff, 0xfe]), body]) : body;
}

function utf16be(text: string): Uint8Array {
  const swapped = Buffer.from(text, "utf16le").swap16();
  return Buffer.concat([Buffer.from([0xfe, 0xff]), swapped]);
}

describe("decodeContactFileBytes fixtures", () => {
  it("decodes the classic Outlook vCard as windows-1250", async () => {
    const { charset, text } = decodeContactFileBytes(await readFixture("outlook/contacts.vcf"));

    assert.equal(charset, "windows-1250");
    assert.match(text, NON_ASCII_RE);
    assert.equal(text.includes(REPLACEMENT_CHARACTER), false);
    assert.ok(text.startsWith("BEGIN:VCARD"));
  });

  it("decodes the Outlook CSV as UTF-8 and removes the BOM", async () => {
    const bytes = await readFixture("outlook/contacts.csv");
    const { charset, text } = decodeContactFileBytes(bytes);

    assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
    assert.equal(charset, "utf-8");
    assert.equal(text.charCodeAt(0) === 0xfe_ff, false);
    assert.ok(text.startsWith("First Name,"));
  });

  it("decodes the Seznam vCard as UTF-8", async () => {
    const { charset, text } = decodeContactFileBytes(await readFixture("seznam/contacts.vcf"));

    assert.equal(charset, "utf-8");
    assert.ok(text.startsWith("BEGIN:VCARD"));
  });

  it("decodes a Samsung vCard that declares CHARSET=UTF-8 as UTF-8", async () => {
    const { charset } = decodeContactFileBytes(await readFixture("samsung/contacts.vcf"));

    assert.equal(charset, "utf-8");
  });
});

describe("decodeContactFileBytes byte order marks", () => {
  it("reads UTF-16 little endian with a BOM", () => {
    const { charset, text } = decodeContactFileBytes(utf16le("Řehoř,Žák", true));

    assert.equal(charset, "utf-16le");
    assert.equal(text, "Řehoř,Žák");
  });

  it("reads UTF-16 big endian with a BOM", () => {
    const { charset, text } = decodeContactFileBytes(utf16be("Řehoř,Žák"));

    assert.equal(charset, "utf-16be");
    assert.equal(text, "Řehoř,Žák");
  });

  it("reads UTF-8 with a BOM", () => {
    const bytes = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from("Žák", "utf8")]);
    const { charset, text } = decodeContactFileBytes(bytes);

    assert.equal(charset, "utf-8");
    assert.equal(text, "Žák");
  });
});

describe("decodeContactFileBytes fallbacks", () => {
  const INVALID_UTF8_BYTE = 0xe9;

  it("reads plain UTF-8 without a BOM", () => {
    const { charset, text } = decodeContactFileBytes(Buffer.from("Žák", "utf8"));

    assert.equal(charset, "utf-8");
    assert.equal(text, "Žák");
  });

  it("falls back to windows-1252 for invalid UTF-8 with no hint", () => {
    const bytes = new Uint8Array([0x4a, INVALID_UTF8_BYTE, 0x72]);
    const { charset, text } = decodeContactFileBytes(bytes);

    assert.equal(charset, "windows-1252");
    assert.equal(text, "Jér");
  });

  it("falls back to windows-1252 for an unknown CHARSET label", () => {
    const head = Buffer.from("BEGIN:VCARD\r\nN;CHARSET=x-no-such-charset:J", "latin1");
    const bytes = Buffer.concat([head, Buffer.from([INVALID_UTF8_BYTE])]);
    const { charset, text } = decodeContactFileBytes(bytes);

    assert.equal(charset, "windows-1252");
    assert.ok(text.endsWith("Jé"));
  });

  it("ignores a UTF-8 CHARSET label when the bytes are not valid UTF-8", () => {
    const head = Buffer.from("BEGIN:VCARD\r\nN;CHARSET=utf-8:J", "latin1");
    const bytes = Buffer.concat([head, Buffer.from([INVALID_UTF8_BYTE])]);

    assert.equal(decodeContactFileBytes(bytes).charset, "windows-1252");
  });

  it("uses a quoted CHARSET label", () => {
    const head = Buffer.from('BEGIN:VCARD\r\nN;CHARSET="windows-1250":', "latin1");
    const bytes = Buffer.concat([head, Buffer.from([0xd8])]);
    const { charset, text } = decodeContactFileBytes(bytes);

    assert.equal(charset, "windows-1250");
    assert.ok(text.endsWith("Ř"));
  });

  it("does not read CHARSET from inside a CSV cell", () => {
    const head = Buffer.from('Name,Notes\r\nJ,"see ;CHARSET=windows-1250:" J', "latin1");
    const bytes = Buffer.concat([head, Buffer.from([0xd8])]);

    assert.equal(decodeContactFileBytes(bytes).charset, "windows-1252");
  });

  it("returns empty text for empty input", () => {
    assert.deepEqual(decodeContactFileBytes(new Uint8Array()), { charset: "utf-8", text: "" });
  });

  it("never throws on arbitrary bytes or a bad fallback label", () => {
    for (let seed = 0; seed < 200; seed += 1) {
      const bytes = new Uint8Array(64).map((_, index) => (seed * 31 + index * 17) % 256);
      assert.doesNotThrow(() => decodeContactFileBytes(bytes));
    }
    assert.doesNotThrow(() => decodeContactFileBytes(new Uint8Array([0xff])));
    assert.doesNotThrow(() => decodeContactFileBytes(utf16le("x", true).subarray(0, 3)));
    assert.doesNotThrow(() =>
      decodeContactFileBytes(new Uint8Array([0xff, 0x41]), { fallbackCharset: "" }),
    );
    assert.doesNotThrow(() =>
      decodeContactFileBytes(new Uint8Array([0xe9]), { fallbackCharset: "not a charset" }),
    );
  });
});

describe("decodeContactFileBytes fallbackCharset", () => {
  it("reads a windows-1250 CSV with no BOM correctly when the caller names the code page", () => {
    const { charset, text } = decodeContactFileBytes(windows1250Csv(), {
      fallbackCharset: "windows-1250",
    });

    assert.equal(charset, "windows-1250");
    assert.ok(text.endsWith(`${WINDOWS_1250_TEXT}\r\n`));
  });

  it("reads the same CSV wrongly as windows-1252 without the option", () => {
    // This is why the option exists: no BOM, no CHARSET= and not UTF-8, so the bytes alone cannot
    // tell windows-1250 from windows-1252. The silent wrong result is what the caller must avoid.
    const { charset, text } = decodeContactFileBytes(windows1250Csv());

    assert.equal(charset, "windows-1252");
    assert.equal(text.includes(WINDOWS_1250_TEXT), false);
    assert.ok(text.includes("Øehoø"));
  });

  it("does not override a UTF-8 BOM", () => {
    const bytes = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from("Řehoř", "utf8")]);
    const { charset, text } = decodeContactFileBytes(bytes, { fallbackCharset: "windows-1250" });

    assert.equal(charset, "utf-8");
    assert.equal(text, "Řehoř");
  });

  it("does not override a UTF-16 BOM", () => {
    const { charset, text } = decodeContactFileBytes(utf16le("Řehoř", true), {
      fallbackCharset: "windows-1251",
    });

    assert.equal(charset, "utf-16le");
    assert.equal(text, "Řehoř");
  });

  it("does not override valid UTF-8 without a BOM", () => {
    const { charset, text } = decodeContactFileBytes(Buffer.from("Řehoř", "utf8"), {
      fallbackCharset: "windows-1251",
    });

    assert.equal(charset, "utf-8");
    assert.equal(text, "Řehoř");
  });

  it("does not override a declared charset", () => {
    const head = Buffer.from("BEGIN:VCARD\r\nN;CHARSET=windows-1250:", "latin1");
    const bytes = Buffer.concat([head, Buffer.from([0xd8])]);
    const { charset, text } = decodeContactFileBytes(bytes, { fallbackCharset: "windows-1251" });

    assert.equal(charset, "windows-1250");
    assert.ok(text.endsWith("Ř"));
  });

  it("ignores an unknown label and uses windows-1252", () => {
    const { charset, text } = decodeContactFileBytes(windows1250Csv(), {
      fallbackCharset: "x-no-such-charset",
    });

    assert.equal(charset, "windows-1252");
    assert.ok(text.includes("Øehoø"));
  });
});

describe("legacyCharsetForCountry", () => {
  it("maps Central European countries to windows-1250", () => {
    for (const code of ["CZ", "SK", "PL", "HU", "HR", "SI", "RO", "BA", "ME", "RS"]) {
      assert.equal(legacyCharsetForCountry(code), "windows-1250", code);
    }
  });

  it("maps Cyrillic countries to windows-1251", () => {
    for (const code of ["RU", "UA", "BG", "BY", "MK"]) {
      assert.equal(legacyCharsetForCountry(code), "windows-1251", code);
    }
  });

  it("maps Greece, Turkey and the Baltic states to their own code pages", () => {
    assert.equal(legacyCharsetForCountry("GR"), "windows-1253");
    assert.equal(legacyCharsetForCountry("TR"), "windows-1254");
    for (const code of ["EE", "LV", "LT"]) {
      assert.equal(legacyCharsetForCountry(code), "windows-1257", code);
    }
  });

  it("maps Western European countries to windows-1252", () => {
    for (const code of ["DE", "FR", "ES", "IT", "NL", "PT", "DK", "SE", "NO", "FI", "US"]) {
      assert.equal(legacyCharsetForCountry(code), "windows-1252", code);
    }
  });

  it("accepts a code in any case", () => {
    assert.equal(legacyCharsetForCountry("cz"), "windows-1250");
    assert.equal(legacyCharsetForCountry("Ru"), "windows-1251");
  });

  it("gives windows-1252 for null, undefined, an empty string and an unknown code", () => {
    assert.equal(legacyCharsetForCountry(null), "windows-1252");
    assert.equal(legacyCharsetForCountry(undefined), "windows-1252");
    assert.equal(legacyCharsetForCountry(""), "windows-1252");
    assert.equal(legacyCharsetForCountry("ZZ"), "windows-1252");
    assert.equal(legacyCharsetForCountry("constructor"), "windows-1252");
  });

  it("returns a label that TextDecoder accepts for every country in the table", () => {
    for (const code of ["CZ", "RU", "GR", "TR", "EE", "DE"]) {
      assert.doesNotThrow(() => new TextDecoder(legacyCharsetForCountry(code)), code);
    }
  });
});
