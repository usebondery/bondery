/**
 * Name parsing and cleaning utilities shared across import flows and the redirect API.
 */
import { trimEndCharacters } from "@bondery/schemas/text/trim-characters";

const PATTERN_2C24_RE = /,$/u;
const PATTERN_5C732B_RE = /\s+/u;
const TRAILING_TITLE_PUNCTUATION = ".,";

/**
 * `Ph. D.`, `Ph.D`, `Ph D` and `PhD` in any spacing and case. The lookarounds keep `PhDr`, `Phil Dunn`
 * and a bare `Ph` or `D` out of the match.
 */
const SPLIT_PHD_RE = /(?<![\p{L}\p{N}])ph\.?\s*d(?![\p{L}\p{N}])\.?/giu;
const NORMAL_PHD = "Ph.D.";

/**
 * Academic and professional titles, lowercase, with no trailing dot. `normalizeNameToken` removes
 * the dot and the comma from a token before the lookup, so `MSc`, `MSc.` and `MSc,` all match.
 * This is the one list for `stripNameTitles` and `repairDirectoryName`.
 */
const NAME_TITLE_TOKENS = new Set([
  "arch",
  "bca",
  "bc",
  "bsc",
  "cpa",
  "csc",
  "dds",
  "dis",
  "doc",
  "dphil",
  "dr",
  "drsc",
  "esq",
  "ing",
  "jd",
  "judr",
  "ma",
  "mba",
  "md",
  "mga",
  "mgr",
  "msc",
  "mudr",
  "mvdr",
  "paeddr",
  "ph.d",
  "phd",
  "phdr",
  "pharmdr",
  "prof",
  "rndr",
  "thdr",
]);

/** Lowercases a token and removes its trailing dots and commas, for the title lookup. */
function normalizeNameToken(token: string): string {
  return trimEndCharacters(token.trim(), TRAILING_TITLE_PUNCTUATION).toLowerCase();
}

/** Writes every spelling of Ph.D. the same way, so the token check sees one token. */
function normalizePhd(value: string): string {
  return value.replace(SPLIT_PHD_RE, NORMAL_PHD);
}

/** Name slots of one contact as a directory export writes them. */
interface DirectoryNameInput {
  /** The vCard `FN`, when there is one. */
  displayName?: string | null;
  firstName: string;
  /**
   * True when the card has a name prefix or suffix (vCard `N`), or a Title or Suffix column (CSV).
   * It says that the given slot is probably a title. A lone title-like given name such as `Ma` in
   * `N:Li;Ma;;;` is a real name without it.
   */
  hasTitleAffixes?: boolean;
  lastName: string;
  middleName?: string | null;
}

interface RepairedDirectoryName {
  firstName: string;
  lastName: string;
  middleName: string | null;
}

function isNameTitleToken(token: string): boolean {
  return NAME_TITLE_TOKENS.has(normalizeNameToken(token));
}

/** Joins the middle names that a repair found, skipping empty parts. */
function joinMiddleNames(...parts: Array<string | null | undefined>): string | null {
  return parts.filter(Boolean).join(" ") || null;
}

/** Removes each `(` and the first `)` after it. A bracket without a partner stays. */
function unwrapParentheses(value: string): string {
  let result = "";
  let position = 0;
  for (;;) {
    const open = value.indexOf("(", position);
    const close = open === -1 ? -1 : value.indexOf(")", open);
    if (close === -1) {
      return result + value.slice(position);
    }
    result += value.slice(position, open) + value.slice(open + 1, close);
    position = close + 1;
  }
}

/**
 * Unwraps parenthetical segments from a name string by removing the brackets
 * but keeping the content inside them.
 * e.g. "Middlename (Lastname)" → "Middlename Lastname"
 * Collapses resulting extra whitespace.
 *
 * @param value Name string potentially containing parenthetical parts.
 * @returns Name string with parentheses removed but their content preserved.
 */
export function stripNameParentheticals(value: string): string {
  return unwrapParentheses(value)
    .replace(/\s{2,}/gu, " ")
    .trim();
}

/**
 * Removes emoji characters from a string, including:
 * - Standard / ZWJ-compound pictographic emoji (😀, 👨‍👩‍👧, etc.)
 * - Flag emoji (🇺🇸, 🇨🇿, etc.) which are pairs of Regional Indicator letters
 * Collapses resulting extra whitespace.
 */
export function stripEmojis(value: string): string {
  return value
    .replace(/\p{Regional_Indicator}+/gu, "") // flag emoji (pairs of RI symbols)
    .replace(/\p{Extended_Pictographic}(?<group1>\u200D\p{Extended_Pictographic})*/gu, "")
    .replace(/\s{2,}/gu, " ")
    .trim();
}

/**
 * Strips common academic/professional title prefixes and suffixes from a name string.
 *
 * @param rawName Raw name string which may contain titles.
 * @returns Name string with leading/trailing title tokens removed.
 */
export function stripNameTitles(rawName: string): string {
  const words = normalizePhd(rawName).split(PATTERN_5C732B_RE).filter(Boolean);
  if (words.length === 0) {
    return "";
  }

  let start = 0;
  let end = words.length - 1;

  while (start <= end && isNameTitleToken(words[start] ?? "")) {
    start += 1;
  }

  while (end >= start && isNameTitleToken(words[end] ?? "")) {
    end -= 1;
  }

  return words
    .slice(start, end + 1)
    .map((w) => w.replace(PATTERN_2C24_RE, "")) // strip trailing commas left by "Name, TITLE" patterns
    .join(" ")
    .trim();
}

/**
 * Splits a last-name field that may contain a middle name into its parts.
 * LinkedIn exports the last name field as "Middle Last", so the final word
 * is treated as the last name and any preceding words as the middle name.
 *
 * @param lastNameInput Raw last-name string from the data source.
 * @returns Object with `middleName` (nullable) and `lastName`.
 */
export function extractNameParts(lastNameInput: string): {
  middleName: string | null;
  lastName: string;
} {
  const words = lastNameInput.trim().split(PATTERN_5C732B_RE).filter(Boolean);

  const lastName = words.at(-1);
  if (lastName === undefined) {
    return { lastName: "", middleName: null };
  }

  if (words.length === 1) {
    return { lastName, middleName: null };
  }

  return { lastName, middleName: words.at(-2) ?? null };
}

/**
 * Normalizes the casing of a name string.
 * Tokens that are entirely uppercase and longer than one character are converted
 * to title case (e.g. "ALEXANDRO" → "Alexandro").
 * Tokens that are already mixed-case (e.g. "McDonald", "O'Brien") are left untouched
 * to avoid mangling legitimate casing.
 * Single-character tokens (initials) are also left unchanged.
 *
 * @param name Cleaned name string (after emoji/title stripping).
 * @returns Name string with all-caps tokens converted to title case.
 */
export function normalizeNameCase(name: string): string {
  return name
    .split(PATTERN_5C732B_RE)
    .map((token) => {
      if (token.length > 1 && token === token.toUpperCase()) {
        return token.charAt(0).toUpperCase() + token.slice(1).toLowerCase();
      }
      return token;
    })
    .join(" ");
}

/**
 * Fully cleans a raw name string: strips emojis then strips academic titles.
 *
 * @param rawName Raw name from external source.
 * @returns Cleaned name string (may be empty if the input was only emojis/titles).
 */
export function cleanPersonName(rawName: string | null | undefined): string {
  if (!rawName || typeof rawName !== "string") {
    return "";
  }
  return stripNameTitles(stripEmojis(rawName.trim()));
}

/**
 * Parses a full name string into first, middle, and last name parts.
 * Strips emojis and title prefixes/suffixes before splitting on whitespace.
 * Mirrors the LinkedIn name parsing pattern used across import flows.
 *
 * @param fullName The raw full name string to parse.
 * @returns Object with `firstName` (always present after cleaning), `middleName` (if 3+ tokens),
 *          and `lastName` (if 2+ tokens). All values are properly cased.
 */
export function parseFullName(fullName: string): {
  firstName: string;
  middleName: string | null;
  lastName: string | null;
} {
  const cleaned = cleanPersonName(fullName);
  const tokens = cleaned.split(PATTERN_5C732B_RE).filter(Boolean);

  const firstName = tokens.at(0);
  const lastName = tokens.at(-1);
  if (firstName === undefined || lastName === undefined) {
    return { firstName: "", lastName: null, middleName: null };
  }

  if (tokens.length === 1) {
    return { firstName, lastName: null, middleName: null };
  }

  if (tokens.length === 2) {
    return { firstName, lastName, middleName: null };
  }

  return { firstName, lastName, middleName: tokens.slice(1, -1).join(" ") };
}

/**
 * Fixes the name slots of a staff-directory contact.
 *
 * A directory export (Outlook with an Exchange or Microsoft 365 address book) puts the academic
 * titles in the given-name slot and the whole name in the family-name slot:
 * `N:Jan Novak;MSc;;Bc.;Ph.D.`. When the given name is only title tokens and the family name is
 * not empty, the real name sits in the family name. When that holds one token, the display name
 * (`FN`) can still give the full name, if it ends with that same token. When it cannot, the given
 * name is erased only if `hasTitleAffixes` is true. Without a title prefix or suffix, a given name
 * such as `Ma` in `N:Li;Ma;;;` is a real name, so the input comes back unchanged. Titles are
 * dropped.
 *
 * Every other input comes back unchanged, so a normal name is safe to pass through. Do not run
 * this on a two-way sync path: a rewritten name would never reach a fixed point.
 *
 * @param input Name slots, the vCard display name when there is one, and whether the card has
 *   title affixes.
 * @returns The repaired name slots.
 */
export function repairDirectoryName(input: DirectoryNameInput): RepairedDirectoryName {
  const unchanged = {
    firstName: input.firstName,
    lastName: input.lastName,
    middleName: input.middleName ?? null,
  };
  const givenTokens = normalizePhd(input.firstName).split(PATTERN_5C732B_RE).filter(Boolean);
  const family = input.lastName.trim();
  if (givenTokens.length === 0 || family === "" || !givenTokens.every(isNameTitleToken)) {
    return unchanged;
  }

  const fromFamily = parseFullName(family);
  if (fromFamily.firstName === "") {
    return unchanged;
  }
  const extraMiddle = stripNameTitles(input.middleName ?? "");

  if (fromFamily.lastName !== null) {
    return {
      firstName: fromFamily.firstName,
      lastName: fromFamily.lastName,
      middleName: joinMiddleNames(fromFamily.middleName, extraMiddle),
    };
  }

  const fromDisplay = parseFullName(input.displayName ?? "");
  if (
    fromDisplay.lastName !== null &&
    fromDisplay.lastName.toLowerCase() === fromFamily.firstName.toLowerCase()
  ) {
    return {
      firstName: fromDisplay.firstName,
      lastName: fromDisplay.lastName,
      middleName: joinMiddleNames(fromDisplay.middleName, extraMiddle),
    };
  }

  // A lone title-like given name (`Ma` in `N:Li;Ma;;;`) is a real name. Erase it only when the
  // card has a title prefix or suffix that says the given slot is a title.
  if (!input.hasTitleAffixes) {
    return unchanged;
  }

  return {
    firstName: "",
    lastName: fromFamily.firstName,
    middleName: joinMiddleNames(extraMiddle),
  };
}

export type { DirectoryNameInput, RepairedDirectoryName };
