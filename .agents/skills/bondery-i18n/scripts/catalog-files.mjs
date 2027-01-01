/** Reads and writes catalog files for the translation commands. */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const LOCALES_DIR = join(ROOT, "packages/translations/src/locales");
const REVIEW_REMINDER =
  "\nReview before commit: glossary nouns (references/locale-profiles.md), plural keys beyond _one and _other (references/grammar.md), and the address form of locales flagged above. Then run `pnpm run check:changed`.";

/** A failure the user can fix. `main` prints its message and sets a non-zero exit code. */
class CliError extends Error {}

function readCatalog(locale, file) {
  const path = join(LOCALES_DIR, locale, file);
  if (!existsSync(path)) {
    return { json: {}, path, raw: "" };
  }
  const raw = readFileSync(path, "utf8");
  return { json: JSON.parse(raw), path, raw };
}

function writeCatalog(target, json) {
  const trailingNewline = target.raw === "" || target.raw.endsWith("\n") ? "\n" : "";
  writeFileSync(target.path, `${JSON.stringify(json, null, 2)}${trailingNewline}`);
}

export { CliError, LOCALES_DIR, REVIEW_REMINDER, ROOT, readCatalog, writeCatalog };
