import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { VCARD_SOURCE_IDS } from "@bondery/schemas";
import {
  ALL_IMPORT_ACCEPT,
  ALL_IMPORT_FILE_KINDS,
  acceptForFileKinds,
  fileKindsOfSources,
} from "./import-file-kinds.js";
import { IMPORT_SOURCES, type ImportSourceUi } from "./import-sources.js";
import { vcardSourceSteps, vcardUploadCopy } from "./vcard-import-copy.js";

const LOCALES_DIR = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../../../../../../../../../packages/translations/src/locales",
);
const SETTINGS_PAGE_PATH = "features/pages/SettingsPage.json";
const LINK_TAG = /<exportLink>[^<]+<\/exportLink>/u;
const LINK_TAG_TEXT = /<exportLink>(?<text>[^<]+)<\/exportLink>/u;
/** The web address each linked step shows. It is the same text in every locale. */
const LINK_TEXT_BY_SOURCE: Record<string, string> = {
  apple: "icloud.com/contacts",
  google: "contacts.google.com",
  outlook: "outlook.cloud.microsoft/people",
  proton: "mail.proton.me",
  seznam: "email.seznam.cz/?&c=abook",
};

const compareText = (left: string, right: string): number => left.localeCompare(right);

const UPLOAD_COPY_KEYS = [
  "DropzoneTitle",
  "DropzoneTitleCsvOrVcf",
  "HaveCsvOrVcfFile",
  "HaveVcfFile",
  "InvalidFile",
  "InvalidFileCsvOrVcf",
  "SelectCsvOrVcfFile",
  "SelectVcfFile",
  "UploadStep",
  "UploadStepCsvOrVcf",
];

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

function readVCardCatalog(locale = "en"): unknown {
  const catalog = JSON.parse(
    readFileSync(join(LOCALES_DIR, locale, SETTINGS_PAGE_PATH), "utf8"),
  ) as unknown;
  const vcard = readNested(catalog, ["DataManagement", "VCardImport"]);
  assert.ok(vcard !== undefined, `DataManagement.VCardImport is missing in ${locale}`);
  return vcard;
}

/** The catalog string of a step key in one locale. */
function stepString(locale: string, key: string): string {
  const value = readNested(readVCardCatalog(locale), key.split("."));
  assert.equal(typeof value, "string", `${key} is missing in ${locale}`);
  return value as string;
}

/** Every locale folder of the translations package, `en` included. */
function allLocales(): string[] {
  return readdirSync(LOCALES_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort(compareText);
}

describe("import sources", () => {
  it("has a non-empty step list for every source, and every step key exists in en", () => {
    const vcard = readVCardCatalog();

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
      for (const { key } of source.steps) {
        const value = readNested(vcard, key.split("."));
        assert.equal(typeof value, "string", `${source.id} step key ${key} is missing in en`);
      }
    }
  });

  it("lists every source id once", () => {
    const byName = (left: string, right: string) => left.localeCompare(right);
    const ids = IMPORT_SOURCES.map((source) => source.id).sort(byName);
    assert.deepEqual(ids, [...VCARD_SOURCE_IDS].sort(byName));
  });

  it("has the copy for both upload variants in en", () => {
    const vcard = readVCardCatalog();
    for (const key of UPLOAD_COPY_KEYS) {
      assert.equal(typeof readNested(vcard, [key]), "string", `${key} is missing in en`);
    }
  });

  it("accepts a CSV only for Outlook", () => {
    const withCsv = IMPORT_SOURCES.filter((source) => source.fileKinds.includes("csv"));
    assert.deepEqual(
      withCsv.map((source) => source.id),
      ["outlook"],
    );
  });

  it("accepts a vCard for every source", () => {
    for (const source of IMPORT_SOURCES) {
      assert.ok(source.fileKinds.includes("vcf"), `${source.id} does not accept a vCard`);
    }
  });
});

describe("acceptForFileKinds", () => {
  it("maps a vCard-only source to .vcf and nothing else", () => {
    const accept = acceptForFileKinds(["vcf"]);
    const extensions = new Set(Object.values(accept).flat());
    assert.deepEqual([...extensions], [".vcf"]);
    assert.ok("text/vcard" in accept);
    assert.ok(!("text/csv" in accept));
  });

  it("maps a CSV and vCard source to both extensions", () => {
    const accept = acceptForFileKinds(["csv", "vcf"]);
    assert.deepEqual(accept["text/csv"], [".csv"]);
    assert.deepEqual(accept["application/vnd.ms-excel"], [".csv"]);
    assert.deepEqual(accept["text/vcard"], [".vcf"]);
  });

  it("lists both extensions under a MIME type that both kinds share", () => {
    const accept = acceptForFileKinds(["csv", "vcf"]);
    assert.deepEqual(accept["application/octet-stream"], [".csv", ".vcf"]);
  });
});

describe("the dropzone accept map", () => {
  it("is the union of the file kinds of all sources", () => {
    assert.deepEqual([...ALL_IMPORT_FILE_KINDS].sort(compareText), ["csv", "vcf"]);
    assert.deepEqual(ALL_IMPORT_ACCEPT, acceptForFileKinds(ALL_IMPORT_FILE_KINDS));
  });

  it("holds .csv and .vcf, whichever source is active", () => {
    const extensions = new Set(Object.values(ALL_IMPORT_ACCEPT).flat());
    assert.deepEqual([...extensions].sort(compareText), [".csv", ".vcf"]);
    // The modal passes this one map to every tile. It takes no source argument.
    assert.deepEqual(ALL_IMPORT_ACCEPT["text/csv"], [".csv"]);
    assert.deepEqual(ALL_IMPORT_ACCEPT["text/vcard"], [".vcf"]);
  });

  it("is derived from the source list", () => {
    const vcardOnly: ImportSourceUi[] = IMPORT_SOURCES.filter(
      (source) => !source.fileKinds.includes("csv"),
    );
    assert.deepEqual(fileKindsOfSources(vcardOnly), ["vcf"]);
    assert.ok(!("text/csv" in acceptForFileKinds(fileKindsOfSources(vcardOnly))));

    const widened = [...vcardOnly, { fileKinds: ["csv"] as const }];
    assert.deepEqual(fileKindsOfSources(widened), ["vcf", "csv"]);
    assert.deepEqual(acceptForFileKinds(fileKindsOfSources(widened))["text/csv"], [".csv"]);
  });

  it("lists each file kind once", () => {
    const sources = [{ fileKinds: ["csv", "vcf"] as const }, { fileKinds: ["vcf"] as const }];
    assert.deepEqual(fileKindsOfSources(sources), ["csv", "vcf"]);
  });
});

describe("vcardUploadCopy", () => {
  const t = ((key: string) => key) as unknown as Parameters<typeof vcardUploadCopy>[0];

  it("names the file types of the tile in the title, label, button, and step", () => {
    const vcf = vcardUploadCopy(t, ["vcf"]);
    assert.equal(vcf.dropzoneTitle, "DropzoneTitle");
    assert.equal(vcf.haveFile, "HaveVcfFile");
    assert.equal(vcf.selectFile, "SelectVcfFile");
    assert.equal(vcf.uploadStep, "UploadStep");

    const both = vcardUploadCopy(t, ["csv", "vcf"]);
    assert.equal(both.dropzoneTitle, "DropzoneTitleCsvOrVcf");
    assert.equal(both.haveFile, "HaveCsvOrVcfFile");
    assert.equal(both.selectFile, "SelectCsvOrVcfFile");
    assert.equal(both.uploadStep, "UploadStepCsvOrVcf");
  });

  it("gives the same invalid-file message on every tile, naming all accepted kinds", () => {
    for (const source of IMPORT_SOURCES) {
      assert.equal(
        vcardUploadCopy(t, source.fileKinds).invalidFile,
        "InvalidFileCsvOrVcf",
        `${source.id} invalid-file copy`,
      );
    }
  });

  it("ends the steps of each tile with its own upload step", () => {
    const google = vcardSourceSteps(t, "google");
    assert.equal(google.at(-1)?.text, "UploadStep");
    const outlook = vcardSourceSteps(t, "outlook");
    assert.equal(outlook.at(-1)?.text, "UploadStepCsvOrVcf");
  });
});

const withLink = IMPORT_SOURCES.flatMap((source) =>
  source.steps.filter((step) => step.link !== undefined).map((step) => ({ source, step })),
);
const linkedKeys = new Set(withLink.map(({ step }) => step.key));

describe("export step links", () => {
  it("links the sources that have a web page for the export, and no others", () => {
    assert.deepEqual(withLink.map(({ source }) => source.id).sort(compareText), [
      "apple",
      "google",
      "outlook",
      "proton",
      "seznam",
    ]);
  });

  it("links to an https: address, with one link per source", () => {
    for (const { source, step } of withLink) {
      assert.equal(new URL(step.link ?? "").protocol, "https:", `${source.id} link`);
    }
    const perSource = withLink.map(({ source }) => source.id);
    assert.equal(new Set(perSource).size, perSource.length);
  });

  it("wraps the link text in a link tag in en and in every locale", () => {
    for (const locale of allLocales()) {
      for (const { step } of withLink) {
        assert.match(stepString(locale, step.key), LINK_TAG, `${locale} ${step.key}`);
        assert.equal(
          stepString(locale, step.key).split("<exportLink>").length - 1,
          1,
          `${locale} ${step.key} has one link tag`,
        );
      }
    }
  });

  it("keeps the link tag in the text of a linked step, and the link on the step", () => {
    const t = ((key: string) => `<exportLink>${key}</exportLink>`) as unknown as Parameters<
      typeof vcardSourceSteps
    >[0];
    const [first] = vcardSourceSteps(t, "google");
    assert.equal(first?.linked?.link, "https://contacts.google.com");
    assert.equal(first?.text, "<exportLink>Sources.google.Step1</exportLink>");
  });
});

describe("export step link text", () => {
  it("wraps the displayed web address, the same text in every locale", () => {
    for (const { source, step } of withLink) {
      const expected = LINK_TEXT_BY_SOURCE[source.id];
      for (const locale of allLocales()) {
        const wrapped = LINK_TAG_TEXT.exec(stepString(locale, step.key))?.groups?.["text"];
        assert.equal(wrapped, expected, `${locale} ${source.id} link text`);
      }
    }
  });

  it("names the tag so the i18n parser keeps the text inside it", () => {
    // `<link>` is an HTML void element. The parser would drop the link text between the tags.
    for (const { step } of withLink) {
      const tagNames = [...stepString("en", step.key).matchAll(/<(?<name>\w+)>/gu)].map(
        (match) => match.groups?.["name"],
      );
      assert.deepEqual(tagNames, ["exportLink"], `${step.key} tag`);
    }
  });

  it("puts no link tag in a step without a link", () => {
    for (const locale of allLocales()) {
      for (const source of IMPORT_SOURCES) {
        for (const step of source.steps) {
          if (linkedKeys.has(step.key)) {
            continue;
          }
          assert.ok(
            !stepString(locale, step.key).includes("<exportLink>"),
            `${locale} ${step.key} has a link tag but no link`,
          );
        }
      }
    }
  });

  it("passes the Seznam labels as values next to the link", () => {
    const [first, second, third] =
      IMPORT_SOURCES.find((source) => source.id === "seznam")?.steps ?? [];
    assert.deepEqual(first?.values, { label: "Všechny kontakty" });
    assert.equal(first?.link, "https://email.seznam.cz/?&c=abook");
    assert.deepEqual(second?.values, { label: "Export kontaktů" });
    assert.equal(second?.link, undefined);
    assert.equal(third?.values, undefined);
  });
});

describe("plain export steps", () => {
  const t = ((key: string) => key) as unknown as Parameters<typeof vcardSourceSteps>[0];

  it("stays a plain string with no link for a source without a web page", () => {
    for (const id of ["nextcloud", "samsung", "other"] as const) {
      const instructions = vcardSourceSteps(t, id);
      assert.ok(instructions.length > 1, `${id} has steps`);
      for (const instruction of instructions) {
        assert.equal(instruction.linked, null, `${id} step is plain`);
      }
    }
    assert.deepEqual(
      vcardSourceSteps(t, "nextcloud").map((instruction) => instruction.text),
      [
        "Sources.nextcloud.Step1",
        "Sources.nextcloud.Step2",
        "Sources.nextcloud.Step3",
        "UploadStep",
      ],
    );
  });

  it("leaves the steps of a linked source without a link as plain text", () => {
    const google = vcardSourceSteps(t, "google");
    assert.deepEqual(
      google.map((instruction) => instruction.linked === null),
      [false, true, true, true],
    );
  });
});
