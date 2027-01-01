#!/usr/bin/env node
/**
 * Translate catalog strings with the DeepL API.
 *
 *   pnpm run i18n:translate -- --file features/pages/SettingsPage.json \
 *     --keys Integration.BrowserExtensionTileTooltip,Integration.DesktopAppTileTooltip
 *
 *   pnpm run i18n:translate -- --list-languages
 *
 * Options:
 *   --file <path>      Catalog file, relative to packages/translations/src/locales/<locale>/.
 *   --keys <a.b,c.d>   Dotted key paths in the English file. A path to an object takes every
 *                      string below it.
 *   --locales <cs,de>  Locales to write. Default: every shipped locale except `en`.
 *   --overwrite        Replace keys that a locale already has. Default: translate missing keys only.
 *   --overwrite-identical
 *                      Replace keys whose locale value still equals English or still holds a long English run.
 *   --overwrite-contaminated
 *                      Replace confirmed copies and neighbor-language markers: Bulgarian from
 *                      Russian, Serbian from German, Croatian, or Polish, Croatian from Polish,
 *                      Polish from Czech or Slovak, Slovenian from Slovak or Czech, Ukrainian from
 *                      Russian, Slovak from Czech, Italian from Portuguese, Danish from Swedish,
 *                      plus Serbian Cyrillic (Cyrillic is transliterated to Latin).
 *   --all-files        Translate every catalog file. `--file` is then optional.
 *   --dry-run          Print the translations and write nothing.
 *   --allow-unenforced-form
 *                      Also write locales where DeepL cannot set formal or informal "you" (it
 *                      only can for DE, ES, FR, IT, NL, PL, PT, RU). Review those by hand: a
 *                      locale must use one form of address.
 *   --list-languages   Print the DeepL target languages and exit.
 *   --apply <path>     Write translations from a JSON file and do not call DeepL. Use it for the
 *                      fallback model when the DeepL quota is used up. Shape:
 *                      { "<locale>": { "<a.b>": "<text>" } }. Each text passes the same checks as a
 *                      DeepL answer. Needs --file. Replaces keys that a locale already has.
 *
 * The key comes from .agents/tools/deepl.env.local (pnpm run env:pull:dev fills it).
 * Only English UI strings from the catalog are sent. Never send user data.
 * After a write, Biome `--write` formats those catalogs so key order matches the repo formatter.
 */

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  CONTAMINATION_SOURCES,
  collectLeaves,
  englishSourceForKey,
  isContaminated,
  isEnglishLeftover,
  pluralCategoriesForLocale,
  readAllowlist,
} from "../../../../packages/translations/scripts/lib/i18n-quality.mjs";
import { applyTranslations } from "./apply-translations.mjs";
import {
  CliError,
  LOCALES_DIR,
  REVIEW_REMINDER,
  ROOT,
  readCatalog,
  writeCatalog,
} from "./catalog-files.mjs";
import {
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
  readApiKeyFromEnvText,
  resolveLocales,
  restoreText,
  setByPath,
  validateTranslation,
} from "./deepl-lib.mjs";

const MANIFEST_PATH = join(ROOT, "packages/translations/manifest.json");
const KEY_FILE = join(ROOT, ".agents/tools/deepl.env.local");
const ALLOWLIST_PATH = join(ROOT, "packages/translations/i18n-quality-allowlist.json");
const QUALITY_ALLOWLIST = readAllowlist(ALLOWLIST_PATH);
const CYRILLIC_PATTERN = /[\u0400-\u04FF]/u;
const PLURAL_SUFFIX_PATTERN = /_(?<category>zero|one|two|few|many|other)$/u;
const BATCH_SIZE = 40;
const MAX_ATTEMPTS = 8;
const RETRY_BASE_MS = 2000;
const RETRY_CAP_MS = 30_000;
const REQUEST_GAP_MS = 250;
const RETRYABLE_STATUS = new Set([429, 502, 503, 504]);
const QUOTA_EXHAUSTED_STATUS = 456;
const ERROR_DETAIL_LIMIT = 200;
const QUOTA_HINT =
  ' The DeepL character quota is used up. Translate with the cheapest model of your subscription (Claude: Haiku) and write the result with --apply. Steps: .agents/skills/bondery-i18n/references/deepl.md, section "When the DeepL quota is used up".';

function loadApiKey() {
  if (existsSync(KEY_FILE)) {
    const fromFile = readApiKeyFromEnvText(readFileSync(KEY_FILE, "utf8"));
    if (fromFile) {
      return fromFile;
    }
  }
  throw new CliError(
    "no DeepL key. Run `pnpm run env:pull:dev` (Infisical), or put DEEPL_API_KEY in .agents/tools/deepl.env.local.",
  );
}

function sleep(ms) {
  return new Promise((done) => {
    setTimeout(done, ms);
  });
}

async function deeplRequest(apiKey, path, init) {
  const url = `${deeplEndpoint(apiKey)}${path}`;
  for (let attempt = 1; ; attempt += 1) {
    const response = await fetch(url, {
      ...init,
      headers: {
        Authorization: `DeepL-Auth-Key ${apiKey}`,
        // DeepL rejects a request that declares a JSON body and has none.
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...init?.headers,
      },
    });
    if (response.ok) {
      return response.json();
    }
    if (RETRYABLE_STATUS.has(response.status) && attempt < MAX_ATTEMPTS) {
      const retryAfterHeader = response.headers.get("retry-after");
      const retryAfter = retryAfterHeader === null ? Number.NaN : Number(retryAfterHeader);
      const waitMs =
        Number.isFinite(retryAfter) && retryAfter > 0
          ? retryAfter * 1000
          : Math.min(RETRY_CAP_MS, RETRY_BASE_MS * 2 ** (attempt - 1));
      console.log(
        `DeepL ${response.status}, retry ${attempt} of ${MAX_ATTEMPTS - 1} in ${waitMs}ms`,
      );
      await sleep(waitMs);
      continue;
    }
    const detail = await response.text();
    const hint = response.status === QUOTA_EXHAUSTED_STATUS ? QUOTA_HINT : "";
    throw new CliError(
      `DeepL answered ${response.status}: ${detail.slice(0, ERROR_DETAIL_LIMIT)}${hint}`,
    );
  }
}

async function fetchTargetLanguages(apiKey) {
  const languages = await deeplRequest(apiKey, "/v2/languages?type=target", { method: "GET" });
  return new Map(languages.map((language) => [language.language.toUpperCase(), language]));
}

async function translateBatch(apiKey, texts, target, formality) {
  const protectedTexts = texts.map(protectText);
  const body = {
    context: DEEPL_CONTEXT,
    preserve_formatting: true,
    source_lang: "EN",
    split_sentences: "nonewlines",
    target_lang: target,
    text: protectedTexts.map((entry) => entry.text),
    ...(formality ? { formality } : {}),
  };
  const result = await deeplRequest(apiKey, "/v2/translate", {
    body: JSON.stringify(body),
    method: "POST",
  });
  return result.translations.map((translation, index) =>
    restoreText(translation.text, protectedTexts[index]),
  );
}

function walkJson(dir, prefix = "", acc = []) {
  if (!existsSync(dir)) {
    return acc;
  }
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      walkJson(full, rel, acc);
    } else if (entry.name.endsWith(".json")) {
      acc.push(rel.replaceAll("\\", "/"));
    }
  }
  return acc;
}

function englishOnlyFiles() {
  const manifest = JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));
  return new Set(
    Object.values(manifest.namespaces)
      .filter((entry) => entry.englishOnly)
      .map((entry) => entry.path.replaceAll("\\", "/")),
  );
}

function allSourceStrings(catalog) {
  return collectSourceStrings(catalog, Object.keys(catalog));
}

function addExtraPluralSources({ file, locale, options, targetJson, work }) {
  if (!(options.isOverwriteIdentical || options.isOverwriteContaminated || options.isOverwrite)) {
    return;
  }
  const localeLeaves = new Map();
  collectLeaves(targetJson, "", localeLeaves);
  const englishOnlyLeaves = new Map();
  collectLeaves(readCatalog("en", file).json, "", englishOnlyLeaves);
  const allowedPlurals = pluralCategoriesForLocale(locale);
  for (const keyPath of localeLeaves.keys()) {
    if (englishOnlyLeaves.has(keyPath) || work.has(keyPath)) {
      continue;
    }
    const plural = PLURAL_SUFFIX_PATTERN.exec(keyPath.split(".").pop() ?? "")?.groups?.category;
    if (plural && !allowedPlurals.has(plural)) {
      continue;
    }
    const englishText = englishSourceForKey(englishOnlyLeaves, keyPath);
    if (englishText) {
      work.set(keyPath, englishText);
    }
  }
}

function shouldTranslateKey({ current, englishText, locale, options, other }) {
  if (options.isOverwrite || current === undefined) {
    return true;
  }
  if (
    options.isOverwriteIdentical &&
    typeof current === "string" &&
    isEnglishLeftover(englishText, current, QUALITY_ALLOWLIST, locale)
  ) {
    return true;
  }
  if (!options.isOverwriteContaminated) {
    return false;
  }
  return isContaminated(locale, englishText, current, other, QUALITY_ALLOWLIST);
}

function byCode([left], [right]) {
  return Number(left > right) - Number(left < right);
}

async function listLanguages(apiKey) {
  const languages = await fetchTargetLanguages(apiKey);
  console.log("DeepL target languages (code, formality support):");
  for (const [code, language] of [...languages].sort(byCode)) {
    console.log(`  ${code}  ${language.supports_formality ? "formality" : "-"}  ${language.name}`);
  }
  console.log("\nShipped locales without a DeepL target:");
  const missing = Object.entries(LOCALE_TARGETS).filter(
    ([, target]) => !languages.has(target.deepl),
  );
  for (const [locale, target] of missing) {
    console.log(`  ${locale} (${target.deepl})`);
  }
  if (missing.length === 0) {
    console.log("  none");
  }
}

async function translateAll(apiKey, wanted, deepl, formality) {
  const translated = [];
  for (let start = 0; start < wanted.length; start += BATCH_SIZE) {
    const batch = wanted.slice(start, start + BATCH_SIZE);
    translated.push(
      ...(await translateBatch(
        apiKey,
        batch.map(([, text]) => text),
        deepl,
        formality,
      )),
    );
    await sleep(REQUEST_GAP_MS);
  }
  return translated;
}

/**
 * Translates one locale.
 *
 * @returns {{ needsAttention: boolean, path: string | null }} `path` is the catalog that was
 *   written, or null when this locale wrote nothing.
 */
function transliterateSerbianKeys({ json, locale, options, wanted }) {
  let nextJson = json;
  let written = 0;
  const needsApi = [];
  for (const [keyPath, englishText] of wanted) {
    const current = getByPath(nextJson, keyPath);
    if (
      locale === "sr" &&
      options.isOverwriteContaminated &&
      typeof current === "string" &&
      CYRILLIC_PATTERN.test(current)
    ) {
      const latin = normalizeTranslation("sr", current);
      const problems = validateTranslation(englishText, latin, { locale });
      if (problems.length === 0) {
        if (options.isDryRun) {
          console.log(`${locale}: ${keyPath} = ${latin}`);
        } else {
          nextJson = setByPath(nextJson, keyPath, latin);
          written += 1;
        }
        continue;
      }
    }
    needsApi.push([keyPath, englishText]);
  }
  return { json: nextJson, needsApi, written };
}

async function writeApiTranslations({ apiKey, deepl, formality, json, locale, needsApi, options }) {
  let nextJson = json;
  let written = 0;
  let needsAttention = false;
  const translated =
    needsApi.length > 0 ? await translateAll(apiKey, needsApi, deepl, formality) : [];
  for (const [index, [keyPath, englishText]] of needsApi.entries()) {
    let text = normalizeTranslation(locale, translated[index]);
    let problems = validateTranslation(englishText, text, { locale });
    const retryable = problems.some(
      (problem) =>
        problem.includes("placeholders differ") ||
        problem.includes("markup tags differ") ||
        problem.includes("is missing from the translation"),
    );
    if (retryable) {
      const [retried] = await translateBatch(apiKey, [englishText], deepl, formality);
      text = normalizeTranslation(locale, retried);
      problems = validateTranslation(englishText, text, { locale });
    }
    if (problems.length > 0) {
      needsAttention = true;
      console.log(`${locale}: ${keyPath} NOT written: ${problems.join("; ")}`);
      continue;
    }
    if (options.isDryRun) {
      console.log(`${locale}: ${keyPath} = ${text}`);
    } else {
      nextJson = setByPath(nextJson, keyPath, text);
      written += 1;
    }
  }
  return { json: nextJson, needsAttention, written };
}

async function runLocale({ apiKey, language, locale, options, source }) {
  const { address, deepl } = LOCALE_TARGETS[locale];
  const target = readCatalog(locale, options.file);
  const otherLocales = CONTAMINATION_SOURCES[locale] ?? [];
  const otherCatalogs = otherLocales.map((otherLocale) => readCatalog(otherLocale, options.file));
  const work = new Map(source);
  addExtraPluralSources({
    file: options.file,
    locale,
    options,
    targetJson: target.json,
    work,
  });
  const wanted = [...work].filter(([keyPath, englishText]) =>
    shouldTranslateKey({
      current: getByPath(target.json, keyPath),
      englishText,
      locale,
      options,
      other: otherCatalogs.map((catalog) => getByPath(catalog.json, keyPath)),
    }),
  );
  if (wanted.length === 0) {
    console.log(`${locale}: nothing to translate`);
    return { needsAttention: false, path: null };
  }

  const formality = formalityFor(locale, language.supports_formality);
  const mayWrite = !options.isDryRun && (formality !== null || options.allowUnenforcedForm);

  const transliterated = transliterateSerbianKeys({
    json: target.json,
    locale,
    options,
    wanted,
  });
  let { json, written } = transliterated;
  const { needsApi } = transliterated;

  if (needsApi.length > 0 && !(options.isDryRun || mayWrite)) {
    console.log(
      `${locale}: NOT written. DeepL cannot set the ${address} form for ${deepl}, so the form could be mixed. Translate by hand, or re-run with --allow-unenforced-form and review.`,
    );
    if (!options.isDryRun && written > 0) {
      writeCatalog(target, json);
    }
    return { needsAttention: true, path: !options.isDryRun && written > 0 ? target.path : null };
  }

  const applied = await writeApiTranslations({
    apiKey,
    deepl,
    formality,
    json,
    locale,
    needsApi,
    options,
  });
  ({ json } = applied);
  written += applied.written;
  const { needsAttention } = applied;

  if (mayWrite && written > 0) {
    writeCatalog(target, json);
  }

  const outcome = options.isDryRun ? "previewed" : `wrote ${written}`;
  const form = formality
    ? `${address} (${formality})`
    : `${address} form NOT enforced: DeepL cannot set it for ${deepl}. Check the locale profile`;
  console.log(`${locale}: ${outcome} of ${wanted.length}, ${form}`);
  return { needsAttention, path: mayWrite && written > 0 ? target.path : null };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.flags.has("apply") || args.values.apply) {
    if (!(args.values.apply && args.values.file)) {
      throw new CliError("--apply needs a JSON file and --file <catalog file>.");
    }
    applyTranslations({
      file: args.values.file,
      isDryRun: args.flags.has("dry-run"),
      path: args.values.apply,
    });
    return;
  }
  const apiKey = loadApiKey();

  if (args.flags.has("list-languages")) {
    await listLanguages(apiKey);
    return;
  }

  const { file, keys } = args.values;
  const allFiles = args.flags.has("all-files");
  const overwriteIdentical = args.flags.has("overwrite-identical");
  const overwriteContaminated = args.flags.has("overwrite-contaminated");
  if (!allFiles && !file) {
    throw new CliError("pass --file <catalog file> or --all-files. See the header of this script.");
  }
  if (
    !allFiles &&
    !keys &&
    !overwriteIdentical &&
    !overwriteContaminated &&
    !args.flags.has("overwrite")
  ) {
    throw new CliError(
      "pass --keys <a.b,c.d>, or --overwrite-identical / --overwrite-contaminated. See the header of this script.",
    );
  }
  const files = allFiles
    ? walkJson(join(LOCALES_DIR, "en")).filter((entry) => !englishOnlyFiles().has(entry))
    : [file];
  const languages = await fetchTargetLanguages(apiKey);

  let needsAttention = false;
  const writtenPaths = [];
  for (const catalogFile of files) {
    const english = readCatalog("en", catalogFile);
    if (!english.raw) {
      throw new CliError(`English catalog not found: ${english.path}`);
    }
    const source = keys
      ? collectSourceStrings(
          english.json,
          keys.split(",").map((key) => key.trim()),
        )
      : allSourceStrings(english.json);
    const options = {
      allowUnenforcedForm: args.flags.has("allow-unenforced-form"),
      file: catalogFile,
      isDryRun: args.flags.has("dry-run"),
      isOverwrite: args.flags.has("overwrite"),
      isOverwriteContaminated: overwriteContaminated,
      isOverwriteIdentical: overwriteIdentical,
    };
    for (const locale of resolveLocales(args.values.locales)) {
      const language = languages.get(LOCALE_TARGETS[locale].deepl);
      if (!language) {
        console.log(
          `${locale}: DeepL has no ${LOCALE_TARGETS[locale].deepl} target. Translate by hand (bondery-i18n).`,
        );
        needsAttention = true;
        continue;
      }
      const result = await runLocale({ apiKey, language, locale, options, source });
      needsAttention = needsAttention || result.needsAttention;
      if (result.path) {
        writtenPaths.push(result.path);
      }
    }
  }

  formatWrittenCatalogs(writtenPaths, { cwd: ROOT });
  if (writtenPaths.length > 0) {
    console.log(`Biome formatted ${writtenPaths.length} catalog file(s).`);
  }

  console.log(REVIEW_REMINDER);
  if (needsAttention) {
    process.exitCode = 1;
  }
}

try {
  await main();
} catch (error) {
  console.error(`i18n:translate: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
