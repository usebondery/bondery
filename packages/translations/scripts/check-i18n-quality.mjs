/**
 * Fail CI when a locale catalog still holds English source text, the wrong
 * script, or a confirmed copy from another language.
 *
 * Key parity cannot catch this: a copied English value is still a present key.
 * Neighbor pairs such as Croatian/Serbian print as a review list. They do not
 * fail the check, because shared wording is real.
 *
 * Usage: node packages/translations/scripts/check-i18n-quality.mjs
 *        (pnpm run check:i18n:quality)
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createCheck } from "../../../scripts/check/check-report.mjs";
import { auditCatalogs } from "./lib/i18n-audit.mjs";
import { loadLocaleLeaves, readAllowlist } from "./lib/i18n-quality.mjs";
import { ALL_LOCALES as LOCALES } from "./lib/namespace-locales.mjs";

const MAX_LISTED = 20;
const check = createCheck("check-i18n-quality");

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const localesRoot = path.join(packageRoot, "src/locales");
const manifest = JSON.parse(readFileSync(path.join(packageRoot, "manifest.json"), "utf8"));
const allowlist = readAllowlist(path.join(packageRoot, "i18n-quality-allowlist.json"));
const englishOnly = new Set(
  Object.values(manifest.namespaces)
    .filter((entry) => entry.englishOnly)
    .map((entry) => entry.path.replaceAll("\\", "/")),
);

const catalogs = Object.fromEntries(
  LOCALES.map((locale) => [locale, loadLocaleLeaves(localesRoot, locale, englishOnly)]),
);

const { failures, neighborReports } = auditCatalogs({
  allowlist,
  catalogs,
  locales: LOCALES,
});

const byKind = new Map();
for (const failure of failures) {
  const list = byKind.get(failure.kind) ?? [];
  list.push(failure);
  byKind.set(failure.kind, list);
}

for (const [kind, list] of byKind) {
  console.log(`\n${kind}: ${list.length}`);
  for (const failure of list.slice(0, MAX_LISTED)) {
    const preview = failure.value.length > 80 ? `${failure.value.slice(0, 77)}...` : failure.value;
    console.log(`  ${failure.locale} ${failure.key}: ${preview}`);
  }
  if (list.length > MAX_LISTED) {
    console.log(`  ... and ${list.length - MAX_LISTED} more`);
  }
}

if (neighborReports.length > 0) {
  console.log("\nNeighbor overlap (review, does not fail):");
  for (const report of neighborReports) {
    console.log(`  ${report.left}/${report.right}: ${report.count} long identical values`);
  }
}

for (const failure of failures) {
  const remedy =
    failure.kind === "unused-plural"
      ? "Remove the unused plural key. This locale never selects that suffix."
      : "Translate the key from English with `pnpm run i18n:translate`, then run `pnpm run check:i18n:quality`.";
  const detail = failure.detail.endsWith(".") ? failure.detail.slice(0, -1) : failure.detail;
  check.add(`${failure.locale} ${failure.key} ${detail}. ${remedy}`);
}

check.ok(`${failures.length} quality failures`);
