/**
 * Byte-level text helpers for the sample-data scripts.
 *
 * Some exports are not UTF-8. Classic Outlook writes vCard 2.1 in a Windows code page and says so
 * in a `CHARSET=` parameter. A script that reads such a file as UTF-8 loses the bytes, and a
 * fixture written back as UTF-8 stops testing the importer's charset handling. The scripts read
 * with {@link readTextFile} and write with {@link encodeText}, so a fixture keeps the charset of
 * its source.
 */
import { readFile } from "node:fs/promises";

const CHARSET_PARAMETER = /CHARSET=(?<charset>[\w-]+)/iu;
/** Single-byte code pages the writer can reverse. A multi-byte charset needs a real codec. */
const SINGLE_BYTE_CHARSET = /^(?:windows-125\d|iso-8859-\d+|latin1|us-ascii)$/u;
const ASCII_LIMIT = 0x80;
const BYTE_COUNT = 256;
const QUESTION_MARK = 0x3f;
const REPLACEMENT_CHARACTER = "�";
const FALLBACK_CHARSET = "windows-1252";

/** A label `TextDecoder` accepts, or `null`. */
function knownCharset(label) {
  try {
    return new TextDecoder(label).encoding;
  } catch {
    return null;
  }
}

/**
 * Picks the charset of an export.
 *
 * Valid UTF-8 wins, and pure ASCII is valid UTF-8. Otherwise the first `CHARSET=` parameter names
 * the charset. A file with neither is read as windows-1252, the usual meaning of "ANSI".
 *
 * @param {Uint8Array} bytes
 * @returns {string} A `TextDecoder` encoding name, such as `utf-8` or `windows-1250`.
 */
function detectCharset(bytes) {
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return "utf-8";
  } catch {
    // Not UTF-8. Look for a declared charset in the ASCII part of the file.
  }
  const ascii = Buffer.from(bytes).toString("latin1");
  const declared = CHARSET_PARAMETER.exec(ascii)?.groups?.charset;
  return (declared === undefined ? null : knownCharset(declared)) ?? FALLBACK_CHARSET;
}

/**
 * Decodes bytes and keeps a leading byte-order mark, so a script can write it back.
 *
 * @param {Uint8Array} bytes
 * @param {string} charset
 * @returns {string}
 */
function decodeText(bytes, charset) {
  return new TextDecoder(charset, { ignoreBOM: true }).decode(bytes);
}

/** Maps every character a single-byte code page can write to its byte. */
function reverseTable(charset) {
  const decoder = new TextDecoder(charset);
  const table = new Map();
  for (let byte = 0; byte < BYTE_COUNT; byte += 1) {
    const character = decoder.decode(Uint8Array.of(byte));
    if (character !== REPLACEMENT_CHARACTER && !table.has(character)) {
      table.set(character, byte);
    }
  }
  return table;
}

/**
 * Encodes text in the charset of its source.
 *
 * A character the code page lacks becomes `?`. A multi-byte charset throws, because a silent
 * wrong encoding would write a fixture that no longer matches its source.
 *
 * @param {string} text
 * @param {string} charset A `TextDecoder` encoding name.
 * @returns {Buffer}
 */
function encodeText(text, charset) {
  if (charset === "utf-8") {
    return Buffer.from(text, "utf8");
  }
  if (!SINGLE_BYTE_CHARSET.test(charset)) {
    throw new Error(`Cannot write ${charset}: only UTF-8 and single-byte charsets are supported`);
  }
  const table = reverseTable(charset);
  const bytes = [];
  for (const character of text) {
    if ((character.codePointAt(0) ?? 0) < ASCII_LIMIT) {
      bytes.push(character.charCodeAt(0));
    } else {
      bytes.push(table.get(character) ?? QUESTION_MARK);
    }
  }
  return Buffer.from(bytes);
}

/**
 * Reads a text file in its own charset.
 *
 * @param {string} filePath
 * @returns {Promise<{ charset: string, text: string }>}
 */
async function readTextFile(filePath) {
  const bytes = await readFile(filePath);
  const charset = detectCharset(bytes);
  return { charset, text: decodeText(bytes, charset) };
}

export { decodeText, detectCharset, encodeText, readTextFile };
