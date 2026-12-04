import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { occupancyMask, parseCsv } from "./csv.mjs";
import { detectCharset, readTextFile } from "./encoding.mjs";
import { isTitleText } from "./name-titles.mjs";
import { logicalProperties, QUOTED_PRINTABLE, quotedPrintableDecode } from "./verify-structure.mjs";

const execFileAsync = promisify(execFile);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const VERIFY = path.join(HERE, "verify-structure.mjs");
const ANONYMIZE = path.join(HERE, "anonymize.mjs");

/** A UID this script generates: a zero UUID, optionally behind the exporter prefix. */
const SYNTHETIC_UID = /^UID:(?:urn:uuid:|[\w.-]+-)0{8}-0000-4000-8000-\d{12}$/u;
const STRUCTURE_PRESERVED = /structure preserved/u;
const LINE_BREAK = /\r?\n/u;
const COMBINING_MARKS = /\p{M}/gu;
const VERSION_FOUR = /^VERSION:4\.0$/mu;

/** A name without diacritics, so `Elená Pařker` compares equal to the base table's `Elena Parker`. */
function foldDiacritics(text) {
  return text.normalize("NFD").replace(COMBINING_MARKS, "");
}

/** Property names whose value must never read as a programming-language null. */
const PERSONAL_PROPERTIES = new Set([
  "ADR",
  "BDAY",
  "EMAIL",
  "FN",
  "N",
  "ORG",
  "TEL",
  "TITLE",
  "X-SAMSUNGADR",
]);

/**
 * Checks one logical property against the base table.
 * @returns {string[]} One message per violation.
 */
function propertyViolations(property, { knownEmails, knownOrganizations }) {
  const name = property.name.split(".").at(-1);
  const value = QUOTED_PRINTABLE.test(property.lhs)
    ? quotedPrintableDecode(property.value)
    : property.value;
  const violations = [];

  if (name === "EMAIL" && value !== "" && !knownEmails.has(value)) {
    violations.push(`unknown email ${value}`);
  }
  if (
    name === "ORG" &&
    value !== "" &&
    value !== ";" &&
    !knownOrganizations.has(value.split(";")[0])
  ) {
    violations.push(`unknown organization ${value}`);
  }
  if (PERSONAL_PROPERTIES.has(name)) {
    if (value.includes("null")) {
      violations.push(`nullish ${name}`);
    }
    if (value.includes("undefined")) {
      violations.push(`undefined ${name}`);
    }
  }
  return violations;
}

/** Every committed fixture, with the source kind the verifier needs. */
const FIXTURES = [
  { kind: "vcf", name: "google", path: path.join(HERE, "google", "contacts.vcf") },
  { kind: "vcf", name: "iphone", path: path.join(HERE, "iphone", "iphone.vcf") },
  { kind: "vcf", name: "outlook", path: path.join(HERE, "outlook", "contacts.vcf") },
  { kind: "vcf", name: "proton", path: path.join(HERE, "proton", "contacts.vcf") },
  { kind: "vcf", name: "samsung", path: path.join(HERE, "samsung", "contacts.vcf") },
  { kind: "vcf", name: "seznam", path: path.join(HERE, "seznam", "contacts.vcf") },
  {
    kind: "instagram",
    name: "instagram",
    path: path.join(HERE, "instagram", "instagram-export.zip"),
  },
  {
    kind: "thunderbird",
    name: "thunderbird",
    path: path.join(HERE, "thunderbird", "contacts.csv"),
  },
  {
    kind: "outlook-csv",
    name: "outlook-csv",
    path: path.join(HERE, "outlook", "contacts.csv"),
  },
];

/** CSV fixtures, with the columns that name a person. */
const CSV_FIXTURES = [
  {
    email: "Primary Email",
    first: "First Name",
    last: "Last Name",
    name: "thunderbird",
    path: path.join(HERE, "thunderbird", "contacts.csv"),
  },
  {
    email: "E-mail Address",
    first: "First Name",
    last: "Last Name",
    name: "outlook-csv",
    path: path.join(HERE, "outlook", "contacts.csv"),
  },
];

async function withTempDir(run) {
  const dir = await mkdtemp(path.join(tmpdir(), "bondery-fixture-shape-"));
  try {
    return await run(dir);
  } finally {
    await rm(dir, { force: true, recursive: true });
  }
}

describe("committed fixtures keep the export structure", () => {
  for (const fixture of FIXTURES) {
    it(`${fixture.name} is stable under re-anonymization`, async () => {
      await withTempDir(async (dir) => {
        const output = path.join(dir, path.basename(fixture.path));
        await execFileAsync(process.execPath, [
          ANONYMIZE,
          fixture.kind,
          "--input",
          fixture.path,
          "--output",
          output,
        ]);
        // Re-anonymizing a fixture must produce the same structure, because the fixture is both
        // the input and the expectation. This catches a fold, field-count, or line-ending drift.
        const { stdout } = await execFileAsync(process.execPath, [
          VERIFY,
          fixture.kind,
          fixture.path,
          output,
          "--structure-only",
        ]);
        assert.match(stdout, STRUCTURE_PRESERVED);
      });
    });
  }
});

function fullNameOf(contact) {
  return [contact.firstName, contact.middleName, contact.lastName].filter(Boolean).join(" ");
}

/** The names and emails a CSV fixture may hold: the base table, with diacritics folded away. */
function knownIdentities(base) {
  return {
    emails: new Set(base.contacts.map((contact) => contact.email)),
    firstNames: new Set(base.contacts.map((contact) => foldDiacritics(contact.firstName))),
    lastNames: new Set(
      base.contacts.flatMap((contact) => [
        foldDiacritics(contact.lastName),
        foldDiacritics(fullNameOf(contact)),
      ]),
    ),
  };
}

/** One message per cell of a CSV row that does not come from the base table. */
function rowViolations(cells, known) {
  const violations = [];
  // A directory export holds titles in the first-name slot, and the fixture keeps them.
  const knownFirst = isTitleText(cells.first) || known.firstNames.has(foldDiacritics(cells.first));
  if (cells.first !== "" && !knownFirst) {
    violations.push(`unknown first name ${cells.first}`);
  }
  if (cells.last !== "" && !known.lastNames.has(foldDiacritics(cells.last))) {
    violations.push(`unknown last name ${cells.last}`);
  }
  if (cells.email !== "" && !known.emails.has(cells.email)) {
    violations.push(`unknown email ${cells.email}`);
  }
  if (cells.all.some((cell) => cell.includes("null") || cell.includes("undefined"))) {
    violations.push("nullish substitute");
  }
  return violations;
}

function csvIdentityViolations(parsed, fixture, base) {
  const known = knownIdentities(base);
  const columns = {
    email: parsed.headers.indexOf(fixture.email),
    first: parsed.headers.indexOf(fixture.first),
    last: parsed.headers.indexOf(fixture.last),
  };
  return parsed.records.flatMap((row) =>
    rowViolations(
      {
        all: row,
        email: (row[columns.email] ?? "").trim(),
        first: (row[columns.first] ?? "").trim(),
        last: (row[columns.last] ?? "").trim(),
      },
      known,
    ),
  );
}

describe("committed fixtures carry no source personal data", () => {
  // Read the base table once, not once per fixture.
  const basePromise = readFile(path.join(HERE, "base-contact-values.json"), "utf8").then(
    JSON.parse,
  );
  const vcfFixtures = FIXTURES.filter((item) => item.kind === "vcf");

  for (const fixture of vcfFixtures) {
    it(`${fixture.name} uses only base-contact-values identities`, async () => {
      const { text } = await readTextFile(fixture.path);
      const base = await basePromise;
      const known = {
        knownEmails: new Set(base.contacts.map((contact) => contact.email)),
        knownOrganizations: new Set(
          base.contacts.map((contact) => contact.organization).filter(Boolean),
        ),
      };

      const violations = logicalProperties(text).flatMap((property) =>
        propertyViolations(property, known),
      );

      assert.deepEqual(violations, [], `${fixture.name} carries source data`);
    });

    it(`${fixture.name} has synthetic UIDs`, async () => {
      const { text } = await readTextFile(fixture.path);
      const violations = text
        .split(LINE_BREAK)
        .filter((line) => line.startsWith("UID:") && !SYNTHETIC_UID.test(line));
      assert.deepEqual(violations, [], `${fixture.name} keeps a source identifier`);
    });
  }
});

describe("committed CSV fixtures carry no source personal data", () => {
  const basePromise = readFile(path.join(HERE, "base-contact-values.json"), "utf8").then(
    JSON.parse,
  );

  for (const fixture of CSV_FIXTURES) {
    it(`${fixture.name} uses only base-contact-values identities`, async () => {
      const { text } = await readTextFile(fixture.path);
      const parsed = parseCsv(text);
      const violations = csvIdentityViolations(parsed, fixture, await basePromise);

      assert.deepEqual(violations, [], `${fixture.name} carries source data`);
      assert.ok(parsed.records.length > 0, `the ${fixture.name} fixture must have rows`);
      assert.ok(
        occupancyMask(parsed.records, parsed.headers.length).some((mask) => mask.includes("1")),
        `the ${fixture.name} fixture must keep filled cells`,
      );
    });
  }
});

describe("committed fixtures keep the raw bytes of their export", () => {
  it("outlook vCard stays windows-1250 with CRLF, so a charset decoder is needed", async () => {
    const bytes = await readFile(path.join(HERE, "outlook", "contacts.vcf"));
    assert.equal(detectCharset(bytes), "windows-1250");
    assert.equal(bytes.includes(Buffer.from("\r\n")), true);
  });

  it("outlook CSV keeps its byte-order mark", async () => {
    const bytes = await readFile(path.join(HERE, "outlook", "contacts.csv"));
    assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
  });

  it("seznam keeps vCard 4.0 with no PRODID", async () => {
    const { text } = await readTextFile(path.join(HERE, "seznam", "contacts.vcf"));
    assert.match(text, VERSION_FOUR);
    assert.equal(text.includes("PRODID"), false);
  });
});
