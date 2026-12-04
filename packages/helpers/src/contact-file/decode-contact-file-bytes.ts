/**
 * Decodes the bytes of an uploaded contacts file (vCard or CSV) into text.
 *
 * Contact apps do not agree on an encoding. New Outlook writes UTF-8 with a BOM. Classic Outlook
 * writes windows-1250 and names it in a `CHARSET=` parameter. Reading every upload as UTF-8 turns
 * the second kind into replacement characters, so the decoder checks the bytes first.
 */

const UTF8_BOM = [0xef, 0xbb, 0xbf] as const;
const UTF16_LE_BOM = [0xff, 0xfe] as const;
const UTF16_BE_BOM = [0xfe, 0xff] as const;

/** Last resort. It maps every byte to a character, so decoding never fails. */
const FALLBACK_CHARSET = "windows-1252";

/**
 * The Windows code page a PC in a country most likely used. A classic Outlook CSV export and a CSV
 * that a local Excel saved again are written in the system ANSI code page, with no BOM and no
 * `CHARSET=`. The bytes alone cannot tell the code pages apart, so the caller guesses from the
 * user's country.
 *
 * This is a guess from the PC locale, not a fact about the file. It is wrong when the file came
 * from a PC in another country, or when a country uses two scripts (Serbia writes Latin and
 * Cyrillic, so RS takes the Latin page). Countries that are not listed use windows-1252.
 */
const LEGACY_CHARSET_BY_COUNTRY: Readonly<Record<string, string>> = {
  BA: "windows-1250",
  BG: "windows-1251",
  BY: "windows-1251",
  CZ: "windows-1250",
  EE: "windows-1257",
  GR: "windows-1253",
  HR: "windows-1250",
  HU: "windows-1250",
  LT: "windows-1257",
  LV: "windows-1257",
  ME: "windows-1250",
  MK: "windows-1251",
  PL: "windows-1250",
  RO: "windows-1250",
  RS: "windows-1250",
  RU: "windows-1251",
  SI: "windows-1250",
  SK: "windows-1250",
  TR: "windows-1254",
  UA: "windows-1251",
};

/**
 * A vCard property line that carries a `CHARSET` parameter, as in `N;LANGUAGE=cs;CHARSET=windows-1250:`.
 * The line shape keeps a CSV cell that mentions `;CHARSET=` from matching.
 */
const CHARSET_PARAMETER_RE = /^[\w.-]+(?:;[^:\r\n]*)?;CHARSET=(?<label>"?[\w.-]+"?)/gimu;
const QUOTE_RE = /"/gu;

interface DecodedContactFile {
  /** Canonical name of the charset used, for example `utf-8` or `windows-1250`. */
  charset: string;
  /** Decoded text. It never starts with a BOM. */
  text: string;
}

interface DecodeContactFileOptions {
  /**
   * `TextDecoder` label used instead of windows-1252 when nothing else decides: no BOM, not valid
   * UTF-8 and no usable `CHARSET=`.
   */
  fallbackCharset?: string;
}

function startsWith(bytes: Uint8Array, prefix: readonly number[]): boolean {
  return prefix.every((value, index) => bytes[index] === value);
}

/** Returns a decoder for `label`, or null when the runtime does not know the label. */
function createDecoder(label: string): TextDecoder | null {
  try {
    return new TextDecoder(label, { ignoreBOM: true });
  } catch {
    return null;
  }
}

function decodeStrictUtf8(bytes: Uint8Array): string | null {
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return null;
  }
}

/**
 * Finds the first declared charset that the runtime can decode and that is not UTF-8.
 * UTF-8 labels are skipped: the caller already knows the bytes are not valid UTF-8, so a UTF-8
 * label cannot describe the file. Classic Outlook mixes both, `windows-1250` on names and
 * `utf-8` on the card layout.
 */
function findDeclaredCharset(bytes: Uint8Array): TextDecoder | null {
  const latin1 = new TextDecoder("latin1").decode(bytes);

  for (const match of latin1.matchAll(CHARSET_PARAMETER_RE)) {
    const label = match.groups?.["label"]?.replace(QUOTE_RE, "");
    if (!label) {
      continue;
    }
    const decoder = createDecoder(label);
    if (decoder !== null && decoder.encoding !== "utf-8") {
      return decoder;
    }
  }

  return null;
}

function decodeWith(decoder: TextDecoder, bytes: Uint8Array): DecodedContactFile {
  return { charset: decoder.encoding, text: decoder.decode(bytes) };
}

/**
 * Turns uploaded file bytes into text.
 *
 * Order: UTF-8 BOM, UTF-16 BOM (little or big endian), valid UTF-8, a `CHARSET=` parameter that
 * names a charset the runtime knows, then `options.fallbackCharset`, then windows-1252. The BOM
 * is removed. The function never throws on bad bytes or on a bad label.
 *
 * A CSV has no `CHARSET=`. When it is not UTF-8, only the caller can tell which code page wrote
 * it, for example from the user's country (see {@link legacyCharsetForCountry}).
 *
 * @param bytes Raw file content.
 * @param options.fallbackCharset `TextDecoder` label to use when nothing in the bytes decides.
 *   An unknown label is ignored.
 * @returns The text and the canonical name of the charset that produced it.
 */
export function decodeContactFileBytes(
  bytes: Uint8Array,
  options?: DecodeContactFileOptions,
): DecodedContactFile {
  if (startsWith(bytes, UTF8_BOM)) {
    return {
      charset: "utf-8",
      text: new TextDecoder("utf-8").decode(bytes.subarray(UTF8_BOM.length)),
    };
  }

  if (startsWith(bytes, UTF16_LE_BOM)) {
    return {
      charset: "utf-16le",
      text: new TextDecoder("utf-16le").decode(bytes.subarray(UTF16_LE_BOM.length)),
    };
  }

  if (startsWith(bytes, UTF16_BE_BOM)) {
    return {
      charset: "utf-16be",
      text: new TextDecoder("utf-16be").decode(bytes.subarray(UTF16_BE_BOM.length)),
    };
  }

  const utf8 = decodeStrictUtf8(bytes);
  if (utf8 !== null) {
    return { charset: "utf-8", text: utf8 };
  }

  const declared = findDeclaredCharset(bytes);
  if (declared !== null) {
    return decodeWith(declared, bytes);
  }

  const fallback =
    (options?.fallbackCharset ? createDecoder(options.fallbackCharset) : null) ??
    new TextDecoder(FALLBACK_CHARSET);
  return decodeWith(fallback, bytes);
}

/**
 * Picks the Windows code page a PC in `countryCode` most likely used for an ANSI text file.
 * Pass the result as `fallbackCharset` to {@link decodeContactFileBytes}. It is a guess. See
 * `LEGACY_CHARSET_BY_COUNTRY`.
 *
 * @param countryCode ISO 3166-1 alpha-2 code in any case, or null.
 * @returns A `TextDecoder` label. windows-1252 for a missing or unknown code.
 */
export function legacyCharsetForCountry(countryCode: string | null | undefined): string {
  const code = countryCode?.trim().toUpperCase() ?? "";
  return Object.hasOwn(LEGACY_CHARSET_BY_COUNTRY, code)
    ? (LEGACY_CHARSET_BY_COUNTRY[code] ?? FALLBACK_CHARSET)
    : FALLBACK_CHARSET;
}

export type { DecodeContactFileOptions, DecodedContactFile };
