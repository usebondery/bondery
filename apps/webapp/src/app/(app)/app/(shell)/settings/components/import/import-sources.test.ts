import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { IMPORT_SOURCES } from "./import-sources.js";

const SETTINGS_PAGE_EN = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../../../../../../../../../packages/translations/src/locales/en/features/pages/SettingsPage.json",
);

function readNested(object: unknown, pathParts: string[]): unknown {
  let current: unknown = object;
  for (const part of pathParts) {
    if (typeof current !== "object" || current === null || !(part in current)) {
      return undefined;
    }
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

describe("import sources", () => {
  it("has a non-empty step list for every source, and every step key exists in en", () => {
    const catalog = JSON.parse(readFileSync(SETTINGS_PAGE_EN, "utf8")) as unknown;
    const vcard = readNested(catalog, ["DataManagement", "VCardImport"]);
    assert.ok(vcard !== undefined, "DataManagement.VCardImport is missing in en");

    assert.equal(typeof readNested(vcard, ["UploadStep"]), "string", "UploadStep is missing in en");

    for (const source of IMPORT_SOURCES) {
      assert.ok(source.steps.length > 0, `${source.id} has no steps`);
      assert.equal(
        typeof readNested(vcard, ["Sources", source.id, "Title"]),
        "string",
        `${source.id} Title is missing in en`,
      );
      assert.equal(
        typeof readNested(vcard, ["Sources", source.id, "Description"]),
        "string",
        `${source.id} Description is missing in en`,
      );
      for (const key of source.steps) {
        const value = readNested(vcard, key.split("."));
        assert.equal(typeof value, "string", `${source.id} step key ${key} is missing in en`);
      }
    }
  });
});
