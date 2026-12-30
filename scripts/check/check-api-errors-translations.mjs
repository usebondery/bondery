/**
 * Fail CI when catalog codes are missing from common.errors.api, or when a
 * non-English locale still holds the English sentence.
 *
 * Usage: node scripts/check/check-api-errors-translations.mjs (pnpm run check:api-errors:translations)
 */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { API_ERROR_CODES } from "@bondery/schemas/errors";
import localeCatalog from "@bondery/schemas/locale/supported-locales.json" with { type: "json" };

import { createCheck } from "./check-report.mjs";

const check = createCheck("check-api-errors-translations");

const __dirname = dirname(fileURLToPath(import.meta.url));
const localesRoot = join(__dirname, "..", "..", "packages", "translations", "src", "locales");
const locales = localeCatalog.supported.map((entry) => entry.code);
const english = JSON.parse(readFileSync(join(localesRoot, "en", "common.json"), "utf8"));
const englishErrors = english.errors?.api ?? {};

for (const locale of locales) {
  const common = JSON.parse(readFileSync(join(localesRoot, locale, "common.json"), "utf8"));
  const apiErrors = common.errors?.api ?? {};

  for (const code of API_ERROR_CODES) {
    const value = apiErrors[code];
    if (typeof value !== "string" || value.trim().length === 0) {
      check.add(
        `${locale}: common.json has no common.errors.api.${code}. Add the code to packages/translations/src/locales/${locale}/common.json under errors.api.`,
      );
      continue;
    }
    if (locale !== "en" && value === englishErrors[code]) {
      check.add(
        `${locale}: common.errors.api.${code} still equals the English sentence. Translate it with \`pnpm run i18n:translate -- --file common.json --keys errors.api.${code} --overwrite-identical\`.`,
      );
    }
  }
}

check.ok(`${API_ERROR_CODES.length} codes × ${locales.length} locales`);
