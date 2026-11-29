import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  collectSourceStrings,
  deeplEndpoint,
  formalityFor,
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

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../../../..");
const FORMAL_SENTENCES_PATTERN = /Sentences use `(?:vous|vy|вы|ви)`/u;
const UNKNOWN_LOCALE_PATTERN = /Unknown locale/u;
const MISSING_KEY_PATTERN = /does not exist/u;

function byText(left, right) {
  return Number(left > right) - Number(left < right);
}

describe("deepl endpoint and key", () => {
  it("uses the free host for a :fx key and the pro host otherwise", () => {
    assert.equal(deeplEndpoint("abc:fx"), "https://api-free.deepl.com");
    assert.equal(deeplEndpoint("abc"), "https://api.deepl.com");
  });

  it("reads the key from dotenv text and drops quotes", () => {
    assert.equal(readApiKeyFromEnvText("# note\nDEEPL_API_KEY=abc123\n"), "abc123");
    assert.equal(readApiKeyFromEnvText('DEEPL_API_KEY="quoted"'), "quoted");
    assert.equal(readApiKeyFromEnvText("DEEPL_API_KEY=\n"), null);
    assert.equal(readApiKeyFromEnvText("OTHER=1"), null);
  });
});

describe("locale table", () => {
  it("has a DeepL target for every shipped locale except en", () => {
    const { supported } = JSON.parse(
      readFileSync(join(ROOT, "packages/schemas/locale/supported-locales.json"), "utf8"),
    );
    const shipped = supported.map((locale) => locale.code).filter((code) => code !== "en");
    assert.deepEqual(Object.keys(LOCALE_TARGETS).sort(byText), shipped.sort(byText));
  });

  it("follows the address form in the locale profiles", () => {
    const profiles = readFileSync(
      join(ROOT, ".agents/skills/bondery-i18n/references/locale-profiles.md"),
      "utf8",
    );
    for (const [locale, { address }] of Object.entries(LOCALE_TARGETS)) {
      const section = profiles.indexOf(`\`${locale}\` /`);
      if (section === -1) {
        continue;
      }
      const end = profiles.indexOf("\n## ", section);
      const body = profiles.slice(section, end === -1 ? undefined : end);
      const usesFormal = FORMAL_SENTENCES_PATTERN.test(body);
      assert.equal(
        address === "formal",
        usesFormal || locale === "pt",
        `${locale} address form differs from its profile`,
      );
    }
  });

  it("maps the address form to a DeepL formality value only when DeepL supports it", () => {
    assert.equal(formalityFor("fr", true), "prefer_more");
    assert.equal(formalityFor("de", true), "prefer_less");
    assert.equal(formalityFor("de", false), null);
  });

  it("rejects an unknown locale and en", () => {
    assert.throws(() => resolveLocales("xx"), UNKNOWN_LOCALE_PATTERN);
    assert.throws(() => resolveLocales("en"), UNKNOWN_LOCALE_PATTERN);
    assert.deepEqual(resolveLocales("cs, de"), ["cs", "de"]);
    assert.equal(resolveLocales(undefined).length, Object.keys(LOCALE_TARGETS).length);
  });
});

describe("placeholder protection", () => {
  it("wraps placeholders only, and restores the text exactly", () => {
    const text = "Hi {name}, open Bondery on GitHub & more: {{support}}";
    const protectedText = protectText(text);
    assert.equal(protectedText.includes("<x>{name}</x>"), true);
    assert.equal(protectedText.includes("<x>{{support}}</x>"), true);
    assert.equal(protectedText.includes("<x>Bondery</x>"), false, "names are not wrapped");
    assert.equal(protectedText.includes("&amp;"), true);
    assert.equal(restoreText(protectedText), text);
  });

  it("passes real markup through and escapes bare angle brackets", () => {
    assert.equal(protectText("Click <b>here</b>"), "Click <b>here</b>");
    assert.equal(protectText("a < b"), "a &lt; b");
  });
});

describe("translation validation", () => {
  it("accepts a translation with the same placeholders, tags and kept names", () => {
    assert.deepEqual(
      validateTranslation(
        "Hi {name}, <b>welcome</b> to Bondery",
        "Ahoj {name}, <b>vítej</b> v Bondery",
      ),
      [],
    );
  });

  it("reports a lost placeholder, a changed tag, a lost name and an empty result", () => {
    assert.equal(validateTranslation("Hi {name}", "Ahoj").length, 1);
    assert.equal(validateTranslation("<b>x</b>", "<i>x</i>").length, 1);
    assert.equal(validateTranslation("Open Bondery", "Otevři aplikaci").length, 1);
    assert.notEqual(validateTranslation("Hi", "  ").length, 0);
  });
});

describe("catalog paths", () => {
  const catalog = { Integration: { Alpha: { One: "1", Two: "2" }, Beta: "b" }, Other: "o" };

  it("collects one string and every string below an object", () => {
    assert.deepEqual([...collectSourceStrings(catalog, ["Other"])], [["Other", "o"]]);
    assert.deepEqual(
      [...collectSourceStrings(catalog, ["Integration.Alpha"])],
      [
        ["Integration.Alpha.One", "1"],
        ["Integration.Alpha.Two", "2"],
      ],
    );
  });

  it("throws for a missing key", () => {
    assert.throws(() => collectSourceStrings(catalog, ["Nope"]), MISSING_KEY_PATTERN);
  });

  it("writes a dotted path into a copy and keeps the receiving object sorted", () => {
    const original = { Integration: { Beta: "b", Delta: "d" } };
    const updated = setByPath(original, "Integration.Charlie", "c");
    assert.deepEqual(Object.keys(updated.Integration), ["Beta", "Charlie", "Delta"]);
    assert.equal(getByPath(updated, "Integration.Charlie"), "c");
    assert.equal(getByPath(original, "Integration.Charlie"), undefined, "input is not changed");
    assert.equal(getByPath(updated, "Integration.Missing"), undefined);
  });

  it("creates objects on the way and replaces an existing string", () => {
    const created = setByPath({}, "New.Deep.Key", "v");
    assert.equal(getByPath(created, "New.Deep.Key"), "v");
    const replaced = setByPath({ A: { B: "old", C: "keep" } }, "A.B", "new");
    assert.deepEqual(replaced, { A: { B: "new", C: "keep" } });
  });
});

describe("argument parsing", () => {
  it("splits values and flags", () => {
    const args = parseArgs(["--file", "a.json", "--dry-run", "--keys", "A.b"]);
    assert.equal(args.values.file, "a.json");
    assert.equal(args.values.keys, "A.b");
    assert.equal(args.flags.has("dry-run"), true);
  });
});
