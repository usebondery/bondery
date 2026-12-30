/**
 * Catalog value quality rules. Key parity can pass while a locale still holds
 * English source text, the wrong script, or a copy from another language.
 * `check-i18n-quality.mjs` is the CI gate. DeepL validation reuses the same rules.
 */

import localeCatalog from "@bondery/schemas/locale/supported-locales.json" with { type: "json" };

import { hasMixedEnglishLeftover } from "./i18n-leftover.mjs";
import {
  CONTAMINATION_SOURCES,
  KEEP_AS_IS,
  PROFILE_MARKERS,
  REPAIR_COPIES,
  SCRIPT_BY_LOCALE,
} from "./i18n-quality-rules.mjs";

const ENDS_WITH_LETTER = /\p{L}$/u;
const STARTS_WITH_LETTER = /^\p{L}/u;
const PLACEHOLDER_PATTERN = /\{\{[^{}]+\}\}|\{[^{}]+\}/gu;
const MARKUP_TAG_PATTERN = /<\/?[A-Za-z][^<>]*>/gu;
const URL_PATTERN = /https?:\/\/\S+/gu;
const EMAIL_PATTERN = /\b[\w.+-]+@[\w.-]+\.\w+\b/gu;
const SHORTCUT_PATTERN = /\bCtrl\+[A-Za-z+]+/gu;
const FILENAME_PATTERN = /\b[\w.*-]+\.(?:json|csv|vcf|zip)\b/gu;
const FORMAT_VALUE_PATTERN = /^(?:<\d+[A-Za-z]+|\{\w+\}[A-Za-z]|\$\d+)$/u;
const CYRILLIC_PATTERN = /[\u0400-\u04FF]/u;
const GREEK_PATTERN = /[\u0370-\u03FF]/u;
const LATIN_LETTER_PATTERN = /[A-Za-z]/u;
const UKRAINIAN_RUSSIAN_LETTERS = /[ыэъёЫЭЪЁ]/u;
const BULGARIAN_RUSSIAN_LETTERS = /[ыэёЫЭЁ]/u;
const SLOVAK_CZECH_LETTERS = /[ěřůĚŘŮ]/u;
const POLISH_LETTERS = /[ąęłńóśźżĄĘŁŃÓŚŹŻ]/u;
const PLURAL_SUFFIX_PATTERN = /_(?<category>zero|one|two|few|many|other)$/u;
const TRAILING_PUNCTUATION_PATTERN = /[.!?]+$/u;
const NEAR_LEFTOVER_MIN_LENGTH = 24;
const INTL_BY_LOCALE = Object.fromEntries(
  localeCatalog.supported.map((entry) => [entry.code, entry.intl]),
);

/**
 * @param {Set<string> | { values: Set<string>, byLocale?: Record<string, Set<string>> }} allowlist
 * @param {string} [locale]
 * @returns {Set<string>}
 */
function allowlistForLocale(allowlist, locale) {
  if (allowlist instanceof Set) {
    return allowlist;
  }
  const merged = new Set(allowlist.values);
  for (const value of allowlist.byLocale?.[locale] ?? []) {
    merged.add(value);
  }
  return merged;
}

/**
 * @param {string} value
 * @param {Set<string> | { values: Set<string>, byLocale?: Record<string, Set<string>> }} allowlist
 * @param {string} [locale]
 * @returns {boolean}
 */
function isKeepAsIs(value, allowlist, locale) {
  const allowed = allowlistForLocale(allowlist, locale);
  if (allowed.has(value) || FORMAT_VALUE_PATTERN.test(value)) {
    return true;
  }
  const hadFilename = FILENAME_PATTERN.test(value);
  FILENAME_PATTERN.lastIndex = 0;
  let stripped = value
    .replaceAll(PLACEHOLDER_PATTERN, "")
    .replaceAll(MARKUP_TAG_PATTERN, "")
    .replaceAll(URL_PATTERN, "")
    .replaceAll(EMAIL_PATTERN, "")
    .replaceAll(SHORTCUT_PATTERN, "")
    .replaceAll(FILENAME_PATTERN, "");
  for (const name of KEEP_AS_IS) {
    stripped = stripped.replaceAll(name, "");
  }
  for (const allowedValue of [...allowed].sort((left, right) => right.length - left.length)) {
    stripped = stripped.replaceAll(allowedValue, "");
  }
  if (hadFilename) {
    stripped = stripped.replaceAll(/\b(?:and|or)\b/giu, "");
  }
  stripped = stripped.replaceAll(/[0-9\s.,:;!?()[\]'"“”‘’/\\|_+\-*=#@%&·→←<>]/gu, "");
  if (hadFilename && stripped.length <= 3) {
    return true;
  }
  return stripped.length === 0;
}

/**
 * @param {string} value
 * @returns {string}
 */
function stripTrailingPunctuation(value) {
  return value.trim().replace(TRAILING_PUNCTUATION_PATTERN, "");
}

/**
 * @param {string} key
 * @returns {string}
 */
function leafName(key) {
  const path = key.includes("::") ? key.slice(key.indexOf("::") + 2) : key;
  return path.slice(path.lastIndexOf(".") + 1);
}

/**
 * @param {string} locale
 * @returns {Set<string>}
 */
function pluralCategoriesForLocale(locale) {
  const intl = INTL_BY_LOCALE[locale];
  if (!intl) {
    return new Set(["one", "other"]);
  }
  return new Set(new Intl.PluralRules(intl).resolvedOptions().pluralCategories);
}

/**
 * English source for a locale key. Extra plural keys use the English `_other` or `_one` form.
 *
 * @param {Map<string, string>} english
 * @param {string} key
 * @returns {string | undefined}
 */
function englishSourceForKey(english, key) {
  if (english.has(key)) {
    return english.get(key);
  }
  const leaf = leafName(key);
  const match = PLURAL_SUFFIX_PATTERN.exec(leaf);
  const category = match?.groups?.category;
  if (!category) {
    return;
  }
  const stemKey = key.slice(0, key.length - category.length - 1);
  return english.get(`${stemKey}_other`) ?? english.get(`${stemKey}_one`) ?? english.get(stemKey);
}

/**
 * @param {string} english
 * @param {string} localeValue
 * @param {Set<string> | { values: Set<string>, byLocale?: Record<string, Set<string>> }} allowlist
 * @param {string} [locale]
 * @returns {boolean}
 */
function isEnglishLeftover(english, localeValue, allowlist, locale) {
  if (isKeepAsIs(english, allowlist, locale) || isKeepAsIs(localeValue, allowlist, locale)) {
    return false;
  }
  if (localeValue === english) {
    return true;
  }
  const strippedEnglish = stripTrailingPunctuation(english);
  if (
    strippedEnglish.length >= NEAR_LEFTOVER_MIN_LENGTH &&
    stripTrailingPunctuation(localeValue) === strippedEnglish
  ) {
    return true;
  }
  return hasMixedEnglishLeftover(english, localeValue);
}

/**
 * Finds the marker as a whole word, in any letter case.
 *
 * @param {string} value
 * @param {string} marker
 * @returns {boolean}
 */
function hasProfileMarker(value, marker) {
  const text = value.toLowerCase();
  const word = marker.toLowerCase();
  for (let at = text.indexOf(word); at !== -1; at = text.indexOf(word, at + 1)) {
    const isWord =
      !ENDS_WITH_LETTER.test(text.slice(0, at)) &&
      !STARTS_WITH_LETTER.test(text.slice(at + word.length));
    if (isWord) {
      return true;
    }
  }
  return false;
}

/**
 * Brand names may take a case ending. `Bondery` still counts when the value has `Bonderi`.
 *
 * @param {string} value
 * @param {string} name
 * @returns {boolean}
 */
function hasBrandName(value, name) {
  if (value.includes(name)) {
    return true;
  }
  return name.length >= 6 && value.includes(name.slice(0, -1));
}

/**
 * @param {string} locale
 * @param {string} english
 * @param {string} value
 * @param {Set<string> | { values: Set<string>, byLocale?: Record<string, Set<string>> }} allowlist
 * @returns {string[]}
 */
function scriptProblems(locale, english, value, allowlist) {
  const problems = [];
  if (isKeepAsIs(english, allowlist, locale) && isKeepAsIs(value, allowlist, locale)) {
    return problems;
  }
  const script = SCRIPT_BY_LOCALE[locale];
  if (script === "latin" && CYRILLIC_PATTERN.test(value)) {
    problems.push("uses Cyrillic. Write Serbian in Latin ekavian (`sr-Latn-RS`).");
  }
  if (
    needsNativeScript({
      allowlist,
      english,
      expected: "cyrillic",
      locale,
      nativePattern: CYRILLIC_PATTERN,
      script,
      value,
    })
  ) {
    problems.push("has no Cyrillic letters. Translate the string into this locale.");
  }
  if (
    needsNativeScript({
      allowlist,
      english,
      expected: "greek",
      locale,
      nativePattern: GREEK_PATTERN,
      script,
      value,
    })
  ) {
    problems.push("has no Greek letters. Translate the string into Greek.");
  }
  if (locale === "uk" && UKRAINIAN_RUSSIAN_LETTERS.test(value)) {
    problems.push("contains Russian letters `ы`, `э`, `ъ`, or `ё`. Use Ukrainian spelling.");
  }
  if (locale === "bg" && BULGARIAN_RUSSIAN_LETTERS.test(value)) {
    problems.push("contains Russian letters `ы`, `э`, or `ё`. Use Bulgarian spelling.");
  }
  if (locale === "sk" && SLOVAK_CZECH_LETTERS.test(value)) {
    problems.push("contains Czech letters `ě`, `ř`, or `ů`. Use Slovak spelling.");
  }
  if ((locale === "hr" || locale === "sr") && POLISH_LETTERS.test(value)) {
    problems.push("contains Polish letters. Translate the string from English.");
  }
  return problems;
}

/**
 * @param {string | undefined} script
 * @param {string} expected
 * @param {string} english
 * @param {string} value
 * @param {Set<string> | { values: Set<string>, byLocale?: Record<string, Set<string>> }} allowlist
 * @param {string} locale
 * @param {RegExp} nativePattern
 * @returns {boolean}
 */
function needsNativeScript({ allowlist, english, expected, locale, nativePattern, script, value }) {
  return (
    script === expected &&
    LATIN_LETTER_PATTERN.test(english) &&
    !nativePattern.test(value) &&
    !isKeepAsIs(value, allowlist, locale)
  );
}

/**
 * @param {string | string[] | undefined} other
 * @returns {string[]}
 */
function otherValues(other) {
  if (Array.isArray(other)) {
    return other;
  }
  if (other === undefined) {
    return [];
  }
  return [other];
}

/**
 * True when a locale value is a confirmed copy or uses a neighbor-language marker.
 *
 * @param {string} locale
 * @param {string} english
 * @param {string} value
 * @param {string | string[] | undefined} other
 * @param {Set<string> | { values: Set<string>, byLocale?: Record<string, Set<string>> }} allowlist
 * @returns {boolean}
 */
function isContaminated(locale, english, value, other, allowlist) {
  if (typeof value !== "string") {
    return false;
  }
  if (locale === "sr" && CYRILLIC_PATTERN.test(value)) {
    return true;
  }
  if (scriptProblems(locale, english, value, allowlist).length > 0) {
    return true;
  }
  if (hasAnyProfileMarker(locale, value)) {
    return true;
  }
  return copiesRepairSource(locale, english, value, other, allowlist);
}

/**
 * @param {string} locale
 * @param {string} value
 * @returns {boolean}
 */
function hasAnyProfileMarker(locale, value) {
  for (const rule of PROFILE_MARKERS) {
    if (rule.locale !== locale) {
      continue;
    }
    if (rule.forbidden.some((marker) => hasProfileMarker(value, marker))) {
      return true;
    }
  }
  return false;
}

/**
 * @param {string} locale
 * @param {string} english
 * @param {string} value
 * @param {string | string[] | undefined} other
 * @param {Set<string> | { values: Set<string>, byLocale?: Record<string, Set<string>> }} allowlist
 * @returns {boolean}
 */
function copiesRepairSource(locale, english, value, other, allowlist) {
  const others = otherValues(other);
  const sources = CONTAMINATION_SOURCES[locale] ?? [];
  if (sources.length === 0 || others.length === 0) {
    return false;
  }
  if (value === english || isKeepAsIs(value, allowlist, locale)) {
    return false;
  }
  return others.some((candidate, index) => {
    if (value !== candidate) {
      return false;
    }
    const source = sources[index] ?? sources[0];
    const rule = REPAIR_COPIES.find((entry) => entry.locale === locale && entry.source === source);
    return value.trim().length >= (rule?.minLength ?? 24);
  });
}

export {
  collectLeaves,
  loadLocaleLeaves,
  readAllowlist,
  walkJson,
} from "./i18n-catalog.mjs";
export { CONTAMINATION_SOURCES, KEEP_AS_IS } from "./i18n-quality-rules.mjs";
export { serbianCyrillicToLatin } from "./i18n-serbian.mjs";
export {
  allowlistForLocale,
  englishSourceForKey,
  hasBrandName,
  hasProfileMarker,
  isContaminated,
  isEnglishLeftover,
  isKeepAsIs,
  leafName,
  pluralCategoriesForLocale,
  scriptProblems,
  stripTrailingPunctuation,
};
