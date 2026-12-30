/**
 * Walk locale catalogs and collect quality failures.
 * Neighbor overlap is reported and does not fail CI.
 */

import {
  englishSourceForKey,
  hasBrandName,
  hasProfileMarker,
  isEnglishLeftover,
  isKeepAsIs,
  leafName,
  pluralCategoriesForLocale,
  scriptProblems,
  stripTrailingPunctuation,
} from "./i18n-quality.mjs";
import {
  BRAND_NAMES,
  FORBIDDEN_COPIES,
  NEIGHBOR_PAIRS,
  PROFILE_MARKERS,
} from "./i18n-quality-rules.mjs";

const PLURAL_SUFFIX_PATTERN = /_(?<category>zero|one|two|few|many|other)$/u;

/**
 * @param {string} english
 * @param {string} value
 * @returns {string[]}
 */
function missingBrandNames(english, value) {
  return BRAND_NAMES.filter((name) => english.includes(name) && !hasBrandName(value, name));
}

/**
 * @param {{ kind: string, locale: string, key: string, value: string, detail: string }[]} failures
 * @param {{ allowedPlurals: Set<string>, key: string, locale: string, value: string }} entry
 */
function auditPluralSuffix(failures, { allowedPlurals, key, locale, value }) {
  const plural = PLURAL_SUFFIX_PATTERN.exec(leafName(key))?.groups?.category;
  if (plural && !allowedPlurals.has(plural)) {
    failures.push({
      detail: `uses plural suffix _${plural}, which this locale never selects`,
      key,
      kind: "unused-plural",
      locale,
      value,
    });
  }
}

/**
 * @param {{ kind: string, locale: string, key: string, value: string, detail: string }[]} failures
 * @param {{
 *   allowlist: Set<string> | { values: Set<string>, byLocale?: Record<string, Set<string>> },
 *   englishValue: string | undefined,
 *   key: string,
 *   locale: string,
 *   value: string,
 * }} entry
 */
function auditEnglishValue(failures, { allowlist, englishValue, key, locale, value }) {
  if (englishValue !== undefined && isEnglishLeftover(englishValue, value, allowlist, locale)) {
    const sameText =
      value === englishValue ||
      stripTrailingPunctuation(value) === stripTrailingPunctuation(englishValue);
    failures.push({
      detail: sameText ? "equals the English source" : "still holds English source text",
      key,
      kind: "english-leftover",
      locale,
      value,
    });
  }
  if (englishValue !== undefined) {
    for (const name of missingBrandNames(englishValue, value)) {
      failures.push({
        detail: `drops ${name}, which English keeps`,
        key,
        kind: "missing-brand",
        locale,
        value,
      });
    }
  }
  for (const problem of scriptProblems(locale, englishValue ?? value, value, allowlist)) {
    failures.push({
      detail: problem,
      key,
      kind: "script",
      locale,
      value,
    });
  }
}

/**
 * @param {{ kind: string, locale: string, key: string, value: string, detail: string }[]} failures
 * @param {string} locale
 * @param {Map<string, string>} catalog
 * @param {Map<string, string>} english
 * @param {Set<string> | { values: Set<string>, byLocale?: Record<string, Set<string>> }} allowlist
 */
function auditLocaleCatalog(failures, locale, catalog, english, allowlist) {
  const allowedPlurals = pluralCategoriesForLocale(locale);
  for (const [key, value] of catalog) {
    const englishValue = englishSourceForKey(english, key);
    auditPluralSuffix(failures, { allowedPlurals, key, locale, value });
    auditEnglishValue(failures, { allowlist, englishValue, key, locale, value });
  }
}

/**
 * @param {{ kind: string, locale: string, key: string, value: string, detail: string }[]} failures
 * @param {Record<string, Map<string, string>>} catalogs
 * @param {Map<string, string>} english
 * @param {Set<string> | { values: Set<string>, byLocale?: Record<string, Set<string>> }} allowlist
 */
function auditForbiddenCopies(failures, catalogs, english, allowlist) {
  for (const rule of FORBIDDEN_COPIES) {
    const left = catalogs[rule.locale];
    const right = catalogs[rule.source];
    if (!(left && right)) {
      continue;
    }
    const keys = new Set([...left.keys(), ...right.keys()]);
    for (const key of keys) {
      const leftValue = left.get(key);
      const rightValue = right.get(key);
      const englishValue = englishSourceForKey(english, key);
      if (leftValue === undefined || rightValue === undefined || leftValue !== rightValue) {
        continue;
      }
      if (
        (englishValue !== undefined && leftValue === englishValue) ||
        isKeepAsIs(leftValue, allowlist, rule.locale) ||
        leftValue.trim().length < rule.minLength
      ) {
        continue;
      }
      failures.push({
        detail: `equals the ${rule.source} catalog`,
        key,
        kind: "cross-locale-copy",
        locale: rule.locale,
        value: leftValue,
      });
    }
  }
}

/**
 * @param {{ kind: string, locale: string, key: string, value: string, detail: string }[]} failures
 * @param {Record<string, Map<string, string>>} catalogs
 */
function auditProfileMarkers(failures, catalogs) {
  for (const rule of PROFILE_MARKERS) {
    const catalog = catalogs[rule.locale];
    if (!catalog) {
      continue;
    }
    for (const [key, value] of catalog) {
      for (const marker of rule.forbidden) {
        if (hasProfileMarker(value, marker)) {
          failures.push({
            detail: `contains ${rule.source} marker "${marker}"`,
            key,
            kind: "profile-marker",
            locale: rule.locale,
            value,
          });
        }
      }
    }
  }
}

/**
 * @param {string | undefined} leftValue
 * @param {string | undefined} rightValue
 * @param {string} englishValue
 * @param {Set<string> | { values: Set<string>, byLocale?: Record<string, Set<string>> }} allowlist
 * @param {string} locale
 * @returns {boolean}
 */
function isNeighborOverlap(leftValue, rightValue, englishValue, allowlist, locale) {
  if (leftValue === undefined || leftValue !== rightValue) {
    return false;
  }
  if (leftValue === englishValue || isKeepAsIs(leftValue, allowlist, locale)) {
    return false;
  }
  return leftValue.trim().length >= 24;
}

/**
 * @param {Record<string, Map<string, string>>} catalogs
 * @param {Map<string, string>} english
 * @param {Set<string> | { values: Set<string>, byLocale?: Record<string, Set<string>> }} allowlist
 * @param {string} left
 * @param {string} right
 * @returns {number}
 */
function countNeighborOverlap(catalogs, english, allowlist, left, right) {
  let count = 0;
  for (const [key, englishValue] of english) {
    const leftValue = catalogs[left]?.get(key);
    const rightValue = catalogs[right]?.get(key);
    if (!isNeighborOverlap(leftValue, rightValue, englishValue, allowlist, left)) {
      continue;
    }
    count += 1;
  }
  return count;
}

/**
 * @param {Record<string, Map<string, string>>} catalogs
 * @param {Map<string, string>} english
 * @param {Set<string> | { values: Set<string>, byLocale?: Record<string, Set<string>> }} allowlist
 * @returns {{ left: string, right: string, count: number }[]}
 */
function neighborOverlapReports(catalogs, english, allowlist) {
  const neighborReports = [];
  for (const [left, right] of NEIGHBOR_PAIRS) {
    const count = countNeighborOverlap(catalogs, english, allowlist, left, right);
    if (count > 0) {
      neighborReports.push({ count, left, right });
    }
  }
  return neighborReports;
}

/**
 * @param {{
 *   catalogs: Record<string, Map<string, string>>,
 *   locales: string[],
 *   allowlist: Set<string>,
 * }} input
 */
export function auditCatalogs({ catalogs, locales, allowlist }) {
  const english = catalogs.en;
  /** @type {{ kind: string, locale: string, key: string, value: string, detail: string }[]} */
  const failures = [];

  for (const locale of locales) {
    if (locale === "en" || !catalogs[locale]) {
      continue;
    }
    auditLocaleCatalog(failures, locale, catalogs[locale], english, allowlist);
  }
  auditForbiddenCopies(failures, catalogs, english, allowlist);
  auditProfileMarkers(failures, catalogs);
  return { failures, neighborReports: neighborOverlapReports(catalogs, english, allowlist) };
}
