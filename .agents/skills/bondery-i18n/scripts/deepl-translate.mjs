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
 *   --dry-run          Print the translations and write nothing.
 *   --allow-unenforced-form
 *                      Also write locales where DeepL cannot set formal or informal "you" (it
 *                      only can for DE, ES, FR, IT, NL, PL, PT, RU). Review those by hand: a
 *                      locale must use one form of address.
 *   --list-languages   Print the DeepL target languages and exit.
 *
 * The key comes from .agents/tools/deepl.env.local (pnpm run env:pull:dev fills it).
 * Only English UI strings from the catalog are sent. Never send user data.
 * After a write, Biome `--write` formats those catalogs so key order matches the repo formatter.
 */

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  collectSourceStrings,
  DEEPL_CONTEXT,
  deeplEndpoint,
  formalityFor,
  formatWrittenCatalogs,
  getByPath,
  LOCALE_TARGETS,
  parseArgs,
  protectText,
  readApiKeyFromEnvText,
  resolveLocales,
  restoreText,
  setByPath,
  validateTranslation,
} from "./deepl-lib.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const LOCALES_DIR = join(ROOT, "packages/translations/src/locales");
const KEY_FILE = join(ROOT, ".agents/tools/deepl.env.local");
const BATCH_SIZE = 40;
const MAX_ATTEMPTS = 3;
const RETRY_BASE_MS = 2000;
const RETRYABLE_STATUS = new Set([429, 502, 503, 504]);
const QUOTA_EXHAUSTED_STATUS = 456;
const ERROR_DETAIL_LIMIT = 200;
const REVIEW_REMINDER =
  "\nReview before commit: glossary nouns (references/locale-profiles.md), plural keys beyond _one and _other (references/grammar.md), and the address form of locales flagged above. Then run `pnpm run check:changed`.";

/** A failure the user can fix. `main` prints its message and sets a non-zero exit code. */
class CliError extends Error {}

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
      await sleep(RETRY_BASE_MS * attempt);
      continue;
    }
    const detail = await response.text();
    const hint =
      response.status === QUOTA_EXHAUSTED_STATUS ? " (the DeepL character quota is used up)" : "";
    throw new CliError(
      `DeepL answered ${response.status}${hint}: ${detail.slice(0, ERROR_DETAIL_LIMIT)}`,
    );
  }
}

async function fetchTargetLanguages(apiKey) {
  const languages = await deeplRequest(apiKey, "/v2/languages?type=target", { method: "GET" });
  return new Map(languages.map((language) => [language.language.toUpperCase(), language]));
}

async function translateBatch(apiKey, texts, target, formality) {
  const body = {
    context: DEEPL_CONTEXT,
    ignore_tags: ["x"],
    preserve_formatting: true,
    source_lang: "EN",
    split_sentences: "nonewlines",
    tag_handling: "xml",
    target_lang: target,
    text: texts.map(protectText),
    ...(formality ? { formality } : {}),
  };
  const result = await deeplRequest(apiKey, "/v2/translate", {
    body: JSON.stringify(body),
    method: "POST",
  });
  return result.translations.map((translation) => restoreText(translation.text));
}

function readCatalog(locale, file) {
  const path = join(LOCALES_DIR, locale, file);
  if (!existsSync(path)) {
    return { json: {}, path, raw: "" };
  }
  const raw = readFileSync(path, "utf8");
  return { json: JSON.parse(raw), path, raw };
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
  }
  return translated;
}

/**
 * Translates one locale.
 *
 * @returns {{ needsAttention: boolean, path: string | null }} `path` is the catalog that was
 *   written, or null when this locale wrote nothing.
 */
async function runLocale({ apiKey, language, locale, options, source }) {
  const { address, deepl } = LOCALE_TARGETS[locale];
  const target = readCatalog(locale, options.file);
  const wanted = [...source].filter(
    ([keyPath]) => options.isOverwrite || getByPath(target.json, keyPath) === undefined,
  );
  if (wanted.length === 0) {
    console.log(`${locale}: nothing to translate`);
    return { needsAttention: false, path: null };
  }

  const formality = formalityFor(locale, language.supports_formality);
  const mayWrite = !options.isDryRun && (formality !== null || options.allowUnenforcedForm);
  if (!(options.isDryRun || mayWrite)) {
    console.log(
      `${locale}: NOT written. DeepL cannot set the ${address} form for ${deepl}, so the form could be mixed. Translate by hand, or re-run with --allow-unenforced-form and review.`,
    );
    return { needsAttention: true, path: null };
  }

  const translated = await translateAll(apiKey, wanted, deepl, formality);
  let needsAttention = false;
  let written = 0;
  let { json } = target;
  for (const [index, [keyPath, englishText]] of wanted.entries()) {
    const text = translated[index];
    const problems = validateTranslation(englishText, text);
    if (problems.length > 0) {
      needsAttention = true;
      console.log(`${locale}: ${keyPath} NOT written: ${problems.join("; ")}`);
      continue;
    }
    if (options.isDryRun) {
      console.log(`${locale}: ${keyPath} = ${text}`);
    } else {
      json = setByPath(json, keyPath, text);
      written += 1;
    }
  }

  if (mayWrite && written > 0) {
    const trailingNewline = target.raw === "" || target.raw.endsWith("\n") ? "\n" : "";
    writeFileSync(target.path, `${JSON.stringify(json, null, 2)}${trailingNewline}`);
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
  const apiKey = loadApiKey();

  if (args.flags.has("list-languages")) {
    await listLanguages(apiKey);
    return;
  }

  const { file, keys } = args.values;
  if (!(file && keys)) {
    throw new CliError(
      "pass --file <catalog file> and --keys <a.b,c.d>. See the header of this script.",
    );
  }
  const options = {
    allowUnenforcedForm: args.flags.has("allow-unenforced-form"),
    file,
    isDryRun: args.flags.has("dry-run"),
    isOverwrite: args.flags.has("overwrite"),
  };

  const english = readCatalog("en", file);
  if (!english.raw) {
    throw new CliError(`English catalog not found: ${english.path}`);
  }
  const source = collectSourceStrings(
    english.json,
    keys.split(",").map((key) => key.trim()),
  );
  const languages = await fetchTargetLanguages(apiKey);

  let needsAttention = false;
  const writtenPaths = [];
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
