import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  BIOME_WRITE_ARGS,
  checkTranslations,
  collectSourceStrings,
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

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../../../..");
const BIOME_BIN = createRequire(join(ROOT, "package.json")).resolve("@biomejs/biome/bin/biome");
const FORMAL_SENTENCES_PATTERN = /Sentences use `(?:vous|vy|вы|ви)`/u;
const APPLIED_TEXT_PATTERN = /de: SharedTitle = Kontakt geteilt/u;
const UNKNOWN_KEY_PATTERN = /NOT written: Unknown is not in the English catalog/u;
const UNKNOWN_LOCALE_PATTERN = /Unknown locale/u;
const MISSING_KEY_PATTERN = /does not exist/u;
const BIOME_FORMAT_REMEDY = /Run: pnpm exec biome check --write --no-errors-on-unmatched/u;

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
  it("wraps placeholders and kept names, and restores the text exactly", () => {
    const text = "Hi {name}, open Bondery on GitHub & more: {{support}}";
    const protectedText = protectText(text);
    assert.equal(protectedText.text.includes("XPH0X"), true);
    assert.equal(protectedText.text.includes("XPH1X"), true);
    assert.equal(protectedText.text.includes("XNM0X"), true);
    assert.equal(restoreText(protectedText.text, protectedText), text);
  });

  it("passes real markup through unchanged", () => {
    const protectedText = protectText("Click <b>here</b>");
    assert.equal(protectedText.text, "Click <b>here</b>");
    assert.equal(protectText("a < b").text, "a < b");
  });
});

describe("normalizeTranslation", () => {
  it("writes Serbian in Latin and leaves other locales unchanged", () => {
    assert.equal(normalizeTranslation("sr", "Претрага"), "Pretraga");
    assert.equal(normalizeTranslation("hr", "Pretraga"), "Pretraga");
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

  it("rejects a translation that is still the English source", () => {
    assert.equal(
      validateTranslation("Sign out of your account", "Sign out of your account").length,
      1,
    );
  });

  it("rejects Serbian Cyrillic until the text is Latin", () => {
    assert.equal(
      validateTranslation("Search", "Претрага", { locale: "sr" }).some((problem) =>
        problem.includes("Cyrillic"),
      ),
      true,
    );
    assert.deepEqual(validateTranslation("Search", "Pretraga", { locale: "sr" }), []);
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

describe("checkTranslations", () => {
  const englishLeaves = new Map([
    ["Title", "Share with {name}"],
    ["Done", "Person shared"],
  ]);

  it("accepts a good text and refuses a lost placeholder, English text and an unknown key", () => {
    const { accepted, problems } = checkTranslations({
      englishLeaves,
      locale: "de",
      translations: { Done: "Kontakt geteilt", Other: "x", Title: "Teilen" },
    });
    assert.deepEqual(accepted, [["Done", "Kontakt geteilt"]]);
    assert.equal(problems.length, 2);

    const english = checkTranslations({
      englishLeaves,
      locale: "de",
      translations: { Done: "Person shared" },
    });
    assert.deepEqual(english.accepted, []);
  });
});

describe("i18n:translate --apply", () => {
  it("reads the English catalog and accepts a translation without a DeepL key", () => {
    const dir = mkdtempSync(join(tmpdir(), "i18n-apply-"));
    try {
      const path = join(dir, "translations.json");
      writeFileSync(path, JSON.stringify({ de: { SharedTitle: "Kontakt geteilt", Unknown: "x" } }));
      const run = spawnSync(
        process.execPath,
        [
          join(dirname(fileURLToPath(import.meta.url)), "deepl-translate.mjs"),
          "--file",
          "features/modals/ShareContactModal.json",
          "--apply",
          path,
          "--dry-run",
        ],
        { encoding: "utf8" },
      );
      assert.match(run.stdout, APPLIED_TEXT_PATTERN);
      assert.match(run.stdout, UNKNOWN_KEY_PATTERN);
      assert.equal(run.status, 1);
    } finally {
      rmSync(dir, { force: true, recursive: true });
    }
  });
});

describe("formatWrittenCatalogs", () => {
  it("does not spawn Biome when no catalogs were written", () => {
    let spawned = false;
    formatWrittenCatalogs([], {
      cwd: ROOT,
      spawn: () => {
        spawned = true;
        return { status: 0 };
      },
    });
    assert.equal(spawned, false);
  });

  it("runs biome check --write on the catalogs", () => {
    const catalog = join(
      ROOT,
      "packages/translations/src/locales/de/features/pages/SettingsPage.json",
    );
    let received = null;
    formatWrittenCatalogs([catalog], {
      biomeBin: BIOME_BIN,
      cwd: ROOT,
      spawn: (_command, args, options) => {
        received = { args, cwd: options.cwd };
        return { status: 0 };
      },
    });
    assert.equal(received.cwd, ROOT);
    assert.deepEqual(received.args.slice(1, 1 + BIOME_WRITE_ARGS.length), BIOME_WRITE_ARGS);
    assert.equal(received.args.at(-1), catalog);
  });

  it("formats written catalogs in batches so the command line stays short", () => {
    const paths = Array.from({ length: 41 }, (_, index) => `catalog-${index}.json`);
    const batches = [];
    formatWrittenCatalogs(paths, {
      biomeBin: BIOME_BIN,
      cwd: ROOT,
      spawn: (_command, args) => {
        batches.push(args.slice(1 + BIOME_WRITE_ARGS.length));
        return { status: 0 };
      },
    });
    assert.equal(batches.length, 2);
    assert.equal(batches[0].length, 40);
    assert.deepEqual(batches[1], ["catalog-40.json"]);
  });

  it("tells the caller to run Biome when formatting fails", () => {
    assert.throws(
      () =>
        formatWrittenCatalogs(["catalog.json"], {
          biomeBin: BIOME_BIN,
          cwd: ROOT,
          spawn: () => ({ status: 1, stderr: "useSortedKeys", stdout: "" }),
        }),
      BIOME_FORMAT_REMEDY,
    );
  });

  it("sorts catalog keys the way Biome does", () => {
    const projectDir = mkdtempSync(join(tmpdir(), "deepl-biome-format-"));
    try {
      writeFileSync(
        join(projectDir, "biome.json"),
        JSON.stringify({
          assist: { actions: { source: { useSortedKeys: "on" } }, enabled: true },
          linter: { enabled: false },
        }),
      );
      mkdirSync(join(projectDir, "locales"), { recursive: true });
      const catalogPath = join(projectDir, "locales", "catalog.json");
      writeFileSync(
        catalogPath,
        `${JSON.stringify({
          DataManagement: {
            ThunderbirdImport: { ImportingProgress: "p", ImportSuccess: "s" },
            VCardImport: { TotalLabel: "t" },
          },
        })}\n`,
      );

      formatWrittenCatalogs([catalogPath], { biomeBin: BIOME_BIN, cwd: projectDir });

      const formatted = JSON.parse(readFileSync(catalogPath, "utf8"));
      assert.deepEqual(Object.keys(formatted.DataManagement), ["ThunderbirdImport", "VCardImport"]);
    } finally {
      rmSync(projectDir, { force: true, recursive: true });
    }
  });
});
