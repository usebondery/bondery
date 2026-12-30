/**
 * Detect English source text that a locale still holds, including mixed
 * leftovers where only a glossary noun was swapped.
 */

import { KEEP_AS_IS } from "./i18n-quality-rules.mjs";

const PLACEHOLDER_PATTERN = /\{\{[^{}]+\}\}|\{[^{}]+\}/gu;
const MARKUP_TAG_PATTERN = /<\/?[A-Za-z][^<>]*>/gu;
const URL_PATTERN = /https?:\/\/\S+/gu;
const HOST_PATTERN = /\b(?:[a-z0-9-]+\.)+[a-z]{2,}(?:[/?#]\S*)?/giu;
const EMAIL_PATTERN = /\b[\w.+-]+@[\w.-]+\.\w+\b/gu;
const FILENAME_PATTERN = /\b[\w.*-]+\.(?:json|csv|vcf|zip)\b/gu;
const PRM_EXPANSION = "Personal Relationship Manager";
const MIXED_LEFTOVER_RUN = 6;
const TOKEN_SPLIT_PATTERN = /[^a-z0-9']+/u;

/**
 * @param {string} text
 * @returns {string[]}
 */
function leftoverTokens(text) {
  let stripped = text
    .replaceAll(PLACEHOLDER_PATTERN, " ")
    .replaceAll(MARKUP_TAG_PATTERN, " ")
    .replaceAll(URL_PATTERN, " ")
    .replaceAll(HOST_PATTERN, " ")
    .replaceAll(EMAIL_PATTERN, " ")
    .replaceAll(FILENAME_PATTERN, " ")
    .replaceAll(PRM_EXPANSION, " ");
  for (const name of [...KEEP_AS_IS].sort((left, right) => right.length - left.length)) {
    stripped = stripped.replaceAll(name, " ");
  }
  return stripped.toLowerCase().split(TOKEN_SPLIT_PATTERN).filter(Boolean);
}

/**
 * Longest consecutive English source token run that still appears in the locale value.
 *
 * @param {string} english
 * @param {string} localeValue
 * @returns {number}
 */
export function longestConsecutiveEnglishRun(english, localeValue) {
  const sourceTokens = leftoverTokens(english);
  const valueTokens = leftoverTokens(localeValue);
  let best = 0;
  for (let start = 0; start < sourceTokens.length; start += 1) {
    for (let valueStart = 0; valueStart < valueTokens.length; valueStart += 1) {
      let run = 0;
      while (
        start + run < sourceTokens.length &&
        valueStart + run < valueTokens.length &&
        sourceTokens[start + run] === valueTokens[valueStart + run]
      ) {
        run += 1;
      }
      best = Math.max(best, run);
    }
  }
  return best;
}

/**
 * True when a locale value still holds a long consecutive run of the English source.
 *
 * @param {string} english
 * @param {string} localeValue
 * @returns {boolean}
 */
export function hasMixedEnglishLeftover(english, localeValue) {
  return longestConsecutiveEnglishRun(english, localeValue) >= MIXED_LEFTOVER_RUN;
}
