/**
 * Helpers for `deepl-translate.mjs`. No network. The tests call these directly.
 * Catalog JSON writes live in the translate script. This module formats those files with Biome.
 */

import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  englishSourceForKey,
  hasBrandName,
  isEnglishLeftover,
  KEEP_AS_IS,
  readAllowlist,
  scriptProblems,
  serbianCyrillicToLatin,
} from "../../../../packages/translations/scripts/lib/i18n-quality.mjs";

const QUALITY_ALLOWLIST = readAllowlist(
  join(
    dirname(fileURLToPath(import.meta.url)),
    "../../../../packages/translations/i18n-quality-allowlist.json",
  ),
);

const FREE_KEY_SUFFIX = ":fx";
const FREE_ENDPOINT = "https://api-free.deepl.com";
const PRO_ENDPOINT = "https://api.deepl.com";
const BIOME_WRITE_ARGS = [
  "check",
  "--write",
  "--no-errors-on-unmatched",
  "--files-ignore-unknown=true",
];
/** Stay under the Windows CreateProcess command-line limit when many catalogs were written. */
const BIOME_PATH_BATCH = 40;

/**
 * DeepL target code and the form of address of each shipped locale.
 *
 * `address` follows `references/locale-profiles.md`: "informal" is `tu`, `du`, `ty` and the like,
 * "formal" is `vous`, `vy`, `вы`. Czech has no profile, so it keeps the form the catalog already
 * uses. A test fails when `supported-locales.json` has a code that this table lacks.
 */
const LOCALE_TARGETS = {
  bg: { address: "informal", deepl: "BG" },
  cs: { address: "formal", deepl: "CS" },
  da: { address: "informal", deepl: "DA" },
  de: { address: "informal", deepl: "DE" },
  el: { address: "informal", deepl: "EL" },
  es: { address: "informal", deepl: "ES" },
  et: { address: "informal", deepl: "ET" },
  fi: { address: "informal", deepl: "FI" },
  fr: { address: "formal", deepl: "FR" },
  hr: { address: "informal", deepl: "HR" },
  hu: { address: "informal", deepl: "HU" },
  it: { address: "informal", deepl: "IT" },
  lt: { address: "informal", deepl: "LT" },
  lv: { address: "informal", deepl: "LV" },
  nb: { address: "informal", deepl: "NB" },
  nl: { address: "informal", deepl: "NL" },
  pl: { address: "informal", deepl: "PL" },
  pt: { address: "formal", deepl: "PT-PT" },
  ro: { address: "informal", deepl: "RO" },
  ru: { address: "formal", deepl: "RU" },
  sk: { address: "formal", deepl: "SK" },
  sl: { address: "informal", deepl: "SL" },
  sr: { address: "informal", deepl: "SR" },
  sv: { address: "informal", deepl: "SV" },
  tr: { address: "informal", deepl: "TR" },
  uk: { address: "formal", deepl: "UK" },
};

const PLACEHOLDER_PATTERN = /\{\{[^{}]+\}\}|\{[^{}]+\}/gu;
const MARKUP_TAG_PATTERN = /<\/?[A-Za-z][^<>]*>/gu;
const API_KEY_LINE_PATTERN = /^DEEPL_API_KEY=(?<value>.*)$/mu;
const QUOTED_VALUE_PATTERN = /^(?<quote>["'])(?<inner>.*)\k<quote>$/u;
const PLACEHOLDER_TOKEN_PATTERN = /XPH(?<index>\d+)X/giu;
const NAME_TOKEN_PATTERN = /XNM(?<index>\d+)X/giu;
const PLACEHOLDER_TOKEN_INDEX = /XPH(?<index>\d+)X/iu;
const NAME_TOKEN_INDEX = /XNM(?<index>\d+)X/iu;

/**
 * Context DeepL reads without billing it. A longer hint made DeepL drop `{limit}` and
 * duplicate `<b>` tags. Keep this short so placeholders and markup survive.
 */
const DEEPL_CONTEXT = "Buttons and settings labels.";

/**
 * Code-unit order, the order catalog files keep their keys in. Do not use `localeCompare`: it
 * follows the machine's locale, and under cs-CZ "Charlie" sorts after "Delta".
 */
function byText(left, right) {
  return Number(left > right) - Number(left < right);
}

/** API base URL for a key. Free keys end in `:fx`. */
function deeplEndpoint(apiKey) {
  return apiKey.endsWith(FREE_KEY_SUFFIX) ? FREE_ENDPOINT : PRO_ENDPOINT;
}

/** Reads `DEEPL_API_KEY` from dotenv text. Quotes around the value are removed. */
function readApiKeyFromEnvText(text) {
  const match = API_KEY_LINE_PATTERN.exec(text);
  if (!match) {
    return null;
  }
  const value = match.groups.value.trim().replace(QUOTED_VALUE_PATTERN, "$<inner>");
  return value === "" ? null : value;
}

/**
 * Replaces placeholders and kept names with tokens DeepL leaves unchanged. XML ignore tags
 * dropped `{limit}` and duplicated `<b>` on some strings, so the request stays plain text.
 *
 * @param {string} text
 * @returns {{ text: string, placeholders: string[], names: string[] }}
 */
function protectText(text) {
  const placeholders = [];
  const names = [];
  let protectedText = text.replaceAll(PLACEHOLDER_PATTERN, (found) => {
    const token = `XPH${placeholders.length}X`;
    placeholders.push(found);
    return token;
  });
  const keptNames = [...KEEP_AS_IS].sort((left, right) => right.length - left.length);
  for (const name of keptNames) {
    protectedText = protectedText.replaceAll(name, () => {
      const token = `XNM${names.length}X`;
      names.push(name);
      return token;
    });
  }
  return { names, placeholders, text: protectedText };
}

/**
 * @param {string} text
 * @param {{ placeholders: string[], names: string[] }} slots
 * @returns {string}
 */
function restoreText(text, slots) {
  return text
    .replaceAll(PLACEHOLDER_TOKEN_PATTERN, (token) => {
      const index = PLACEHOLDER_TOKEN_INDEX.exec(token)?.groups?.index;
      return slots.placeholders[Number(index)] ?? token;
    })
    .replaceAll(NAME_TOKEN_PATTERN, (token) => {
      const index = NAME_TOKEN_INDEX.exec(token)?.groups?.index;
      return slots.names[Number(index)] ?? token;
    });
}

function sortedMatches(text, pattern) {
  return [...text.matchAll(pattern)].map((match) => match[0]).sort(byText);
}

/**
 * Compares a translation with its source. Returns a list of problems, empty when the
 * placeholders and the markup tags match.
 *
 * @param {string} source
 * @param {string} translated
 * @param {{ locale?: string, allowlist?: Set<string> }} [options]
 */
function validateTranslation(source, translated, options = {}) {
  const problems = [];
  const allowlist = options.allowlist ?? QUALITY_ALLOWLIST;
  const sourcePlaceholders = sortedMatches(source, PLACEHOLDER_PATTERN);
  const translatedPlaceholders = sortedMatches(translated, PLACEHOLDER_PATTERN);
  if (sourcePlaceholders.join("|") !== translatedPlaceholders.join("|")) {
    problems.push(
      `placeholders differ: source [${sourcePlaceholders.join(", ")}], translation [${translatedPlaceholders.join(", ")}]`,
    );
  }
  const sourceTags = sortedMatches(source, MARKUP_TAG_PATTERN);
  const translatedTags = sortedMatches(translated, MARKUP_TAG_PATTERN);
  if (sourceTags.join("|") !== translatedTags.join("|")) {
    problems.push(
      `markup tags differ: source [${sourceTags.join(", ")}], translation [${translatedTags.join(", ")}]`,
    );
  }
  for (const name of KEEP_AS_IS) {
    if (source.includes(name) && !hasBrandName(translated, name)) {
      problems.push(`"${name}" is missing from the translation`);
    }
  }
  if (translated.trim() === "") {
    problems.push("translation is empty");
  }
  if (isEnglishLeftover(source, translated, allowlist, options.locale)) {
    problems.push("translation equals the English source. Translate the string.");
  }
  if (options.locale) {
    problems.push(...scriptProblems(options.locale, source, translated, allowlist));
  }
  return problems;
}

/**
 * DeepL `SR` may return Cyrillic. The shipped Serbian locale is Latin.
 *
 * @param {string} locale
 * @param {string} text
 * @returns {string}
 */
function normalizeTranslation(locale, text) {
  return locale === "sr" ? serbianCyrillicToLatin(text) : text;
}

function collectLeaves(node, prefix, found) {
  if (typeof node === "string") {
    found.set(prefix, node);
    return;
  }
  if (node !== null && typeof node === "object") {
    for (const [key, child] of Object.entries(node)) {
      collectLeaves(child, `${prefix}.${key}`, found);
    }
  }
}

/**
 * Resolves key paths against the English catalog. A path to a string gives that string. A path
 * to an object gives every string below it.
 *
 * @returns Map of dotted path to English text.
 * @throws When a path does not exist or holds no strings.
 */
function collectSourceStrings(catalog, keyPaths) {
  const found = new Map();
  for (const keyPath of keyPaths) {
    let node = catalog;
    for (const part of keyPath.split(".")) {
      if (node === null || typeof node !== "object" || !(part in node)) {
        throw new Error(`Key "${keyPath}" does not exist in the English catalog`);
      }
      node = node[part];
    }
    const before = found.size;
    collectLeaves(node, keyPath, found);
    if (found.size === before) {
      throw new Error(`Key "${keyPath}" holds no strings`);
    }
  }
  return found;
}

/** Reads a dotted path. Returns undefined when any part is missing. */
function getByPath(object, keyPath) {
  let node = object;
  for (const part of keyPath.split(".")) {
    if (node === null || typeof node !== "object" || !(part in node)) {
      return;
    }
    node = node[part];
  }
  return node;
}

function withSortedKeys(object) {
  return Object.fromEntries(
    Object.keys(object)
      .sort(byText)
      .map((key) => [key, object[key]]),
  );
}

/**
 * Returns a copy of `object` with a string at a dotted path. Objects on the way are created.
 * The object that receives the key keeps its keys in alphabetical order, as every catalog file
 * does. The input is not changed.
 */
function setByPath(object, keyPath, value) {
  const [head, ...rest] = keyPath.split(".");
  const base = object !== null && typeof object === "object" ? object : {};
  if (rest.length === 0) {
    return withSortedKeys({ ...base, [head]: value });
  }
  return { ...base, [head]: setByPath(base[head], rest.join("."), value) };
}

/** Parses `--name value` and `--flag` arguments. */
function parseArgs(argv) {
  const args = { flags: new Set(), values: {} };
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token.startsWith("--")) {
      continue;
    }
    const name = token.slice(2);
    const next = argv[index + 1];
    if (next !== undefined && !next.startsWith("--")) {
      args.values[name] = next;
      index += 1;
    } else {
      args.flags.add(name);
    }
  }
  return args;
}

/**
 * Checks the translations of one locale that did not come from DeepL.
 *
 * @param englishLeaves Map of key path to English text.
 * @returns {{ accepted: [string, string][], problems: string[] }}
 */
function checkTranslations({ englishLeaves, locale, translations }) {
  const accepted = [];
  const problems = [];
  for (const [keyPath, raw] of Object.entries(translations)) {
    const englishText = englishSourceForKey(englishLeaves, keyPath);
    if (!englishText) {
      problems.push(`${keyPath} is not in the English catalog`);
      continue;
    }
    if (typeof raw !== "string" || raw.trim() === "") {
      problems.push(`${keyPath} is empty`);
      continue;
    }
    const text = normalizeTranslation(locale, raw);
    const found = validateTranslation(englishText, text, { locale });
    if (found.length > 0) {
      problems.push(`${keyPath}: ${found.join("; ")}`);
    } else {
      accepted.push([keyPath, text]);
    }
  }
  return { accepted, problems };
}

/**
 * Chooses the locales to translate. `requested` is a comma list or undefined for all.
 *
 * @throws For a code that is not a shipped locale or is `en`.
 */
function resolveLocales(requested) {
  const all = Object.keys(LOCALE_TARGETS);
  if (!requested) {
    return all;
  }
  const codes = requested
    .split(",")
    .map((code) => code.trim())
    .filter(Boolean);
  for (const code of codes) {
    if (!(code in LOCALE_TARGETS)) {
      throw new Error(`Unknown locale "${code}". Shipped targets: ${all.join(", ")}`);
    }
  }
  return codes;
}

/**
 * The `formality` value for a locale, or null when DeepL cannot set it for the language.
 *
 * @param supportsFormality From `GET /v2/languages?type=target`.
 */
function formalityFor(locale, supportsFormality) {
  if (!supportsFormality) {
    return null;
  }
  return LOCALE_TARGETS[locale].address === "formal" ? "prefer_more" : "prefer_less";
}

/**
 * Runs Biome `--write` on catalogs the translator just wrote. Key order then matches the
 * repo formatter. No-op when `paths` is empty.
 *
 * @param {string[]} paths Absolute catalog paths.
 * @param {{ biomeBin?: string, cwd: string, spawn?: typeof spawnSync }} options
 */
function formatWrittenCatalogs(paths, options) {
  if (paths.length === 0) {
    return;
  }

  const spawn = options.spawn ?? spawnSync;
  const biomeBin =
    options.biomeBin ?? createRequire(import.meta.url).resolve("@biomejs/biome/bin/biome");
  for (let start = 0; start < paths.length; start += BIOME_PATH_BATCH) {
    const batch = paths.slice(start, start + BIOME_PATH_BATCH);
    const result = spawn(process.execPath, [biomeBin, ...BIOME_WRITE_ARGS, ...batch], {
      cwd: options.cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    if (result.error || result.status !== 0) {
      const detail = `${result.stderr ?? ""}${result.stdout ?? ""}`.trim();
      throw new Error(
        `Biome could not format the catalogs it wrote. Run: pnpm exec biome check --write --no-errors-on-unmatched ${batch.join(" ")}. ${detail}`,
      );
    }
  }
}

export { KEEP_AS_IS } from "../../../../packages/translations/scripts/lib/i18n-quality.mjs";
export {
  BIOME_WRITE_ARGS,
  checkTranslations,
  collectLeaves,
  collectSourceStrings,
  DEEPL_CONTEXT,
  deeplEndpoint,
  formalityFor,
  formatWrittenCatalogs,
  getByPath,
  LOCALE_TARGETS,
  normalizeTranslation,
  parseArgs,
  protectText,
  QUALITY_ALLOWLIST,
  readApiKeyFromEnvText,
  resolveLocales,
  restoreText,
  setByPath,
  validateTranslation,
};
