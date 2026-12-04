/**
 * Layer 2: the Thunderbird parser resolves a real Address Book CSV.
 *
 * The committed fixture keeps the exporter's occupancy: empty cells stay empty, filled cells
 * carry identities from `base-contact-values.json`. Synthetic rows cover HTML entities, an
 * email stored as a name, and a Display Name fallback.
 */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { setGeocoderForTests } from "../../lib/integrations/mapy.js";
import { parseThunderbirdCsvUpload } from "../../routes/import/thunderbird/parser.js";
import { emailValuesOf, encodeWindows1250, loadUpload, phoneNumbersOf } from "./fixtures.js";
import { createMemoryGeocoder, knownPlaces } from "./geocoder.js";

const CSV_NEEDS_QUOTING = /[",\n]/u;
const HEADER =
  "First Name,Last Name,Display Name,Nickname,Primary Email,Secondary Email,Screen Name,Work Phone,Home Phone,Fax Number,Pager Number,Mobile Number,Home Address,Home Address 2,Home City,Home State,Home ZipCode,Home Country,Work Address,Work Address 2,Work City,Work State,Work ZipCode,Work Country,Job Title,Department,Organization,Web Page 1,Web Page 2,Birth Year,Birth Month,Birth Day,Custom 1,Custom 2,Custom 3,Custom 4,Notes";
const HEADERS = HEADER.split(",");
const HEADER_ERROR = /Invalid Thunderbird CSV format/u;
const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[a-z]+$/iu;

let corpusGeocoder: Awaited<ReturnType<typeof createMemoryGeocoder>>;

before(async () => {
  corpusGeocoder = createMemoryGeocoder(await knownPlaces());
});

beforeEach(() => {
  setGeocoderForTests(corpusGeocoder);
});

after(() => {
  setGeocoderForTests(null);
});

function csvField(value: string): string {
  if (CSV_NEEDS_QUOTING.test(value)) {
    return `"${value.replaceAll('"', '""')}"`;
  }
  return value;
}

function thunderbirdRow(values: Record<string, string>): string {
  return HEADERS.map((header) => csvField(values[header] ?? "")).join(",");
}

function parseRows(rows: string[]): Promise<Awaited<ReturnType<typeof parseThunderbirdCsvUpload>>> {
  return parseThunderbirdCsvUpload([
    { content: Buffer.from([HEADER, ...rows].join("\n"), "utf8"), fileName: "contacts.csv" },
  ]);
}

describe("thunderbird import: committed fixture", () => {
  it("reads one contact per row and keeps names from the base table", async () => {
    const contacts = await parseThunderbirdCsvUpload([
      await loadUpload("thunderbird/contacts.csv"),
    ]);

    assert.equal(contacts.length, 1337);
    assert.ok(contacts.some((contact) => contact.isValid));
    const named = contacts.filter(
      (contact) => contact.firstName.length > 0 || contact.lastName.length > 0,
    );
    assert.equal(named.length, contacts.filter((contact) => contact.isValid).length);
  });

  it("reads emails and phones from filled columns", async () => {
    const contacts = await parseThunderbirdCsvUpload([
      await loadUpload("thunderbird/contacts.csv"),
    ]);
    const withEmail = contacts.filter((contact) => contact.emails.length > 0);
    const withPhone = contacts.filter((contact) => contact.phones.length > 0);

    assert.ok(withEmail.length > 0, "filled Primary Email cells must become emails");
    assert.ok(withPhone.length > 0, "filled phone cells must become phones");
    assert.ok(
      withEmail.every((contact) =>
        contact.emails.every((email) => EMAIL_PATTERN.test(email.value)),
      ),
    );
    assert.ok(
      withPhone.every((contact) => phoneNumbersOf(contact).some((number) => number.length > 0)),
    );
  });
});

describe("thunderbird import: row quirks", () => {
  it("decodes HTML numeric entities in names", async () => {
    const [contact] = await parseRows([
      thunderbirdRow({
        "Display Name": "St&#283;p&#225;n Nov&#225;k",
        "First Name": "St&#283;p&#225;n",
        "Last Name": "Nov&#225;k",
      }),
    ]);

    assert.ok(contact !== undefined);
    assert.equal(contact.firstName, "Stěpán");
    assert.equal(contact.lastName, "Novák");
    assert.equal(contact.isValid, true);
  });

  it("moves an email stored as a name into emails and marks the row invalid", async () => {
    const [contact] = await parseRows([
      thunderbirdRow({
        "Display Name": "info@example.test",
        "First Name": "info@example.test",
        "Primary Email": "info@example.test",
      }),
    ]);

    assert.ok(contact !== undefined);
    assert.equal(contact.firstName, "");
    assert.equal(contact.lastName, "");
    assert.equal(contact.isValid, false);
    assert.deepEqual(emailValuesOf(contact), ["info@example.test"]);
  });

  it("splits a Display Name when first and last are empty", async () => {
    const [contact] = await parseRows([
      thunderbirdRow({
        "Display Name": "Ada Lovelace",
      }),
    ]);

    assert.ok(contact !== undefined);
    assert.equal(contact.firstName, "Ada");
    assert.equal(contact.lastName, "Lovelace");
    assert.equal(contact.isValid, true);
  });
});

describe("thunderbird import: mapped fields", () => {
  it("builds a headline from job title and organization", async () => {
    const [contact] = await parseRows([
      thunderbirdRow({
        "First Name": "Ada",
        "Job Title": "Engineer",
        "Last Name": "Lovelace",
        Organization: "Analytical",
      }),
    ]);

    assert.ok(contact !== undefined);
    assert.equal(contact.headline, "Engineer @Analytical");
  });

  it("reads a birthday from year, month, and day", async () => {
    const [contact] = await parseRows([
      thunderbirdRow({
        "Birth Day": "18",
        "Birth Month": "4",
        "Birth Year": "1992",
        "First Name": "Ada",
        "Last Name": "Lovelace",
      }),
    ]);

    assert.ok(contact !== undefined);
    assert.deepEqual(contact.importantDates, [
      { date: "1992-04-18", note: null, type: "birthday" },
    ]);
  });

  it("rejects a file whose header is not the Thunderbird export header", async () => {
    await assert.rejects(
      () =>
        parseThunderbirdCsvUpload([
          {
            content: Buffer.from("name,email\nAda,ada@example.com\n", "utf8"),
            fileName: "contacts.csv",
          },
        ]),
      HEADER_ERROR,
    );
  });
});

describe("thunderbird import: file encoding", () => {
  const text = [HEADER, thunderbirdRow({ "First Name": "Řehoř", "Last Name": "Novak" })].join("\n");
  const windows1250Upload = { content: encodeWindows1250(text), fileName: "contacts.csv" };

  it("reads a windows-1250 file with the code page of the user's country", async () => {
    const [contact] = await parseThunderbirdCsvUpload([windows1250Upload], "CZ");

    assert.ok(contact !== undefined);
    assert.equal(contact.firstName, "Řehoř");
    assert.equal(contact.lastName, "Novak");
  });

  it("reads the same bytes as windows-1252 when the country is unknown", async () => {
    const [contact] = await parseThunderbirdCsvUpload([windows1250Upload], null);

    assert.ok(contact !== undefined);
    assert.equal(contact.firstName, "Øehoø");
  });

  it("reads a UTF-8 file with a BOM the same as one without", async () => {
    const plain = Buffer.from(text, "utf8");
    const withBom = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), plain]);
    const read = async (content: Buffer) =>
      (await parseThunderbirdCsvUpload([{ content, fileName: "contacts.csv" }], "CZ")).map(
        ({ firstName, lastName }) => ({ firstName, lastName }),
      );

    assert.deepEqual(await read(withBom), await read(plain));
    assert.deepEqual(await read(withBom), [{ firstName: "Řehoř", lastName: "Novak" }]);
  });
});
