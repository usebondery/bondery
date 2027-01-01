import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { collectLeaves } from "../../../../packages/translations/scripts/lib/i18n-quality.mjs";
import { CliError, REVIEW_REMINDER, ROOT, readCatalog, writeCatalog } from "./catalog-files.mjs";
import {
  checkTranslations,
  formatWrittenCatalogs,
  resolveLocales,
  setByPath,
} from "./deepl-lib.mjs";

/** Writes the translations of a fallback model. A text that fails a check is not written. */
function applyTranslations({ file, isDryRun, path }) {
  const english = readCatalog("en", file);
  if (!english.raw) {
    throw new CliError(`English catalog not found: ${english.path}`);
  }
  const englishLeaves = new Map();
  collectLeaves(english.json, "", englishLeaves);
  const byLocale = JSON.parse(readFileSync(resolve(path), "utf8"));
  if (Object.keys(byLocale).length === 0) {
    throw new CliError(`No locale in ${path}.`);
  }
  const writtenPaths = [];
  let rejected = 0;

  for (const locale of resolveLocales(Object.keys(byLocale).join(","))) {
    const target = readCatalog(locale, file);
    const { accepted, problems } = checkTranslations({
      englishLeaves,
      locale,
      translations: byLocale[locale],
    });
    for (const problem of problems) {
      console.log(`${locale}: NOT written: ${problem}`);
    }
    rejected += problems.length;
    let { json } = target;
    for (const [keyPath, text] of accepted) {
      console.log(`${locale}: ${keyPath} = ${text}`);
      json = setByPath(json, keyPath, text);
    }
    if (!isDryRun && accepted.length > 0) {
      writeCatalog(target, json);
      writtenPaths.push(target.path);
    }
  }

  const missing = resolveLocales().filter((locale) => !(locale in byLocale));
  if (missing.length > 0) {
    console.log(`No translation in the file for: ${missing.join(", ")}`);
  }
  formatWrittenCatalogs(writtenPaths, { cwd: ROOT });
  console.log(`Wrote ${writtenPaths.length} catalog file(s), refused ${rejected} text(s).`);
  console.log(REVIEW_REMINDER);
  if (rejected > 0) {
    process.exitCode = 1;
  }
}

export { applyTranslations };
