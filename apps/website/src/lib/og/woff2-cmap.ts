import { brotliDecompressSync } from "node:zlib";

/**
 * Reads the set of Unicode code points a WOFF2 font maps to a glyph, from its `cmap` table.
 *
 * Why it exists: the OG fonts test must prove coverage without rendering an image, and the repo
 * has no font parser. A WOFF2 file is a header, a table directory and one Brotli stream with every
 * table in directory order. Only `glyf`, `loca` and `hmtx` are transformed. `cmap` is stored as
 * is, so a reader needs no WOFF2 decoder, only the table directory and Node's own Brotli.
 *
 * Specs: https://www.w3.org/TR/WOFF2/ and https://learn.microsoft.com/typography/opentype/spec/cmap
 */

const WOFF2_SIGNATURE = 0x77_4f_46_32;
const HEADER_BYTES = 48;
/** The low 6 bits of a directory flag byte name the table tag. 63 means a 4-byte tag follows. */
const TAG_INDEX_RANGE = 64;
const ARBITRARY_TAG_FLAG = 63;
/** A `UIntBase128` byte holds 7 bits of value and a continue flag worth 128. */
const BASE128_RADIX = 128;
const BASE128_MAX_BYTES = 5;
const UINT16_RANGE = 65_536;
/** `glyf` and `loca` are transformed with transform version 0 and stored plain with version 3. */
const NULL_TRANSFORM_FOR_GLYF_AND_LOCA = 3;

/** Known table tags in the order the WOFF2 directory numbers them (index 0 is `cmap`). */
const KNOWN_TAGS = [
  "cmap",
  "head",
  "hhea",
  "hmtx",
  "maxp",
  "name",
  "OS/2",
  "post",
  "cvt ",
  "fpgm",
  "glyf",
  "loca",
  "prep",
  "CFF ",
  "VORG",
  "EBDT",
  "EBLC",
  "gasp",
  "hdmx",
  "kern",
  "LTSH",
  "PCLT",
  "VDMX",
  "vhea",
  "vmtx",
  "BASE",
  "GDEF",
  "GPOS",
  "GSUB",
  "EBSC",
  "JSTF",
  "MATH",
  "CBDT",
  "CBLC",
  "COLR",
  "CPAL",
  "SVG ",
  "sbix",
  "acnt",
  "avar",
  "bdat",
  "bloc",
  "bsln",
  "cvar",
  "fdsc",
  "feat",
  "fmtx",
  "fvar",
  "gvar",
  "hsty",
  "just",
  "lcar",
  "mort",
  "morx",
  "opbd",
  "prop",
  "trak",
  "Zapf",
  "Silf",
  "Glat",
  "Gloc",
  "Feat",
  "Sill",
] as const;

type TableEntry = { readonly length: number; readonly tag: string };

/** `UIntBase128`: big-endian groups of 7 bits, the high bit set on every byte but the last. */
function readBase128(view: DataView, start: number): { next: number; value: number } {
  let value = 0;
  for (let index = 0; index < BASE128_MAX_BYTES; index += 1) {
    const byte = view.getUint8(start + index);
    value = value * BASE128_RADIX + (byte % BASE128_RADIX);
    if (byte < BASE128_RADIX) {
      return { next: start + index + 1, value };
    }
  }
  throw new Error("WOFF2: a UIntBase128 value is longer than five bytes");
}

/** Table directory entries with the length each table has inside the decompressed stream. */
function readDirectory(view: DataView): { entries: TableEntry[]; streamStart: number } {
  const tableCount = view.getUint16(12);
  const entries: TableEntry[] = [];
  let cursor = HEADER_BYTES;
  for (let index = 0; index < tableCount; index += 1) {
    const flags = view.getUint8(cursor);
    cursor += 1;
    const tagIndex = flags % TAG_INDEX_RANGE;
    let tag: string;
    if (tagIndex === ARBITRARY_TAG_FLAG) {
      tag = String.fromCodePoint(
        view.getUint8(cursor),
        view.getUint8(cursor + 1),
        view.getUint8(cursor + 2),
        view.getUint8(cursor + 3),
      );
      cursor += 4;
    } else {
      tag = KNOWN_TAGS[tagIndex] ?? "";
    }
    const original = readBase128(view, cursor);
    cursor = original.next;
    const transformVersion = Math.floor(flags / TAG_INDEX_RANGE);
    const isGlyfOrLoca = tag === "glyf" || tag === "loca";
    const isTransformed = isGlyfOrLoca
      ? transformVersion !== NULL_TRANSFORM_FOR_GLYF_AND_LOCA
      : transformVersion !== 0;
    let length = original.value;
    if (isTransformed) {
      const transformed = readBase128(view, cursor);
      cursor = transformed.next;
      length = transformed.value;
    }
    entries.push({ length, tag });
  }
  return { entries, streamStart: cursor };
}

/** `value` modulo 2^16, also for a negative value: format 4 glyph ids wrap around. */
function wrapUint16(value: number): number {
  return ((value % UINT16_RANGE) + UINT16_RANGE) % UINT16_RANGE;
}

/** Code points of one `cmap` subtable in format 4 (BMP segments). */
function readFormat4(view: DataView, start: number, into: Set<number>): void {
  const segmentCount = view.getUint16(start + 6) / 2;
  const endCodes = start + 14;
  const startCodes = endCodes + segmentCount * 2 + 2;
  const idDeltas = startCodes + segmentCount * 2;
  const idRangeOffsets = idDeltas + segmentCount * 2;
  for (let segment = 0; segment < segmentCount; segment += 1) {
    const first = view.getUint16(startCodes + segment * 2);
    const last = view.getUint16(endCodes + segment * 2);
    const delta = view.getInt16(idDeltas + segment * 2);
    const rangeOffset = view.getUint16(idRangeOffsets + segment * 2);
    for (let codePoint = first; codePoint <= last && codePoint !== 0xff_ff; codePoint += 1) {
      let glyph: number;
      if (rangeOffset === 0) {
        glyph = wrapUint16(codePoint + delta);
      } else {
        const glyphAddress = idRangeOffsets + segment * 2 + rangeOffset + (codePoint - first) * 2;
        const raw = view.getUint16(glyphAddress);
        glyph = raw === 0 ? 0 : wrapUint16(raw + delta);
      }
      if (glyph !== 0) {
        into.add(codePoint);
      }
    }
  }
}

/** Code points of one `cmap` subtable in format 12 (full Unicode, groups). */
function readFormat12(view: DataView, start: number, into: Set<number>): void {
  const groupCount = view.getUint32(start + 12);
  for (let group = 0; group < groupCount; group += 1) {
    const at = start + 16 + group * 12;
    const first = view.getUint32(at);
    const last = view.getUint32(at + 4);
    const firstGlyph = view.getUint32(at + 8);
    for (let codePoint = first; codePoint <= last; codePoint += 1) {
      if (firstGlyph + (codePoint - first) !== 0) {
        into.add(codePoint);
      }
    }
  }
}

/**
 * Every code point the font maps to a glyph other than `.notdef`.
 *
 * @throws when the bytes are not WOFF2, hold no `cmap`, or use only `cmap` formats this reader
 *   does not know (it reads formats 4 and 12, which cover every font in this repo).
 */
export function readWoff2Codepoints(bytes: Uint8Array): Set<number> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0) !== WOFF2_SIGNATURE) {
    throw new Error("Not a WOFF2 file: the signature is not wOF2");
  }
  const { entries, streamStart } = readDirectory(view);
  const compressedLength = view.getUint32(20);
  const stream = brotliDecompressSync(bytes.subarray(streamStart, streamStart + compressedLength));

  let offset = 0;
  for (const { tag, length } of entries) {
    if (tag !== "cmap") {
      offset += length;
      continue;
    }
    const cmap = new DataView(stream.buffer, stream.byteOffset + offset, length);
    const codePoints = new Set<number>();
    const subtableCount = cmap.getUint16(2);
    for (let index = 0; index < subtableCount; index += 1) {
      const subtableStart = cmap.getUint32(4 + index * 8 + 4);
      const format = cmap.getUint16(subtableStart);
      if (format === 4) {
        readFormat4(cmap, subtableStart, codePoints);
      } else if (format === 12) {
        readFormat12(cmap, subtableStart, codePoints);
      }
    }
    if (codePoints.size === 0) {
      throw new Error("WOFF2: the cmap table has no format 4 or format 12 subtable with glyphs");
    }
    return codePoints;
  }
  throw new Error("WOFF2: the font has no cmap table");
}
