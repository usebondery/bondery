/**
 * Academic and honorific titles in a person name.
 *
 * A title is not personal data. A directory export puts titles in odd slots, so the anonymizer keeps
 * them where the source has them, and the fixture tests accept them.
 */

/**
 * Academic and honorific tokens, lowercase with the dots removed. A title is not personal data,
 * and a directory export puts it in odd slots, so the anonymizer keeps it where the source has it.
 * `ph` and `d` are here because `Ph. D.` splits into two tokens.
 */
const NAME_TITLE_TOKENS = new Set([
  "arch",
  "bc",
  "bca",
  "bsc",
  "csc",
  "d",
  "dis",
  "doc",
  "dr",
  "drsc",
  "et",
  "ing",
  "jr",
  "judr",
  "llm",
  "mba",
  "miss",
  "mr",
  "mrs",
  "ms",
  "msc",
  "mudr",
  "mvdr",
  "paeddr",
  "pharmdr",
  "ph",
  "phd",
  "phdr",
  "prof",
  "rndr",
  "sr",
  "thdr",
]);
const NAME_SEPARATOR = /[\s,]+/u;
const TITLE_PUNCTUATION = /[.,]/gu;

export function isTitleToken(token) {
  return NAME_TITLE_TOKENS.has(token.replaceAll(TITLE_PUNCTUATION, "").toLowerCase());
}

/** True when the text is one or more titles and nothing else, such as `Bc. et Bc.` or `MSc`. */
export function isTitleText(text) {
  const tokens = text.split(NAME_SEPARATOR).filter(Boolean);
  return tokens.length > 0 && tokens.every(isTitleToken);
}

/** The source text when it is only titles, otherwise nothing. */
export function titlesOrEmpty(text) {
  return isTitleText(text) ? text : "";
}
