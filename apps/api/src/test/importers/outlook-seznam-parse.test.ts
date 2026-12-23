/**
 * Layer 2: the upload dispatcher reads the Outlook and Seznam exports through the real entry.
 *
 * The fixtures are raw bytes. The Outlook vCard is windows-1250 with CRLF, the Outlook CSV is
 * UTF-8 with a BOM, and the Seznam vCard is vCard 4.0 with a family-only name. The dispatcher
 * decodes the bytes, picks a reader from the content, and returns one kind of contact.
 */
import assert from "node:assert/strict";
import { after, beforeEach, describe, it } from "node:test";
import type { VCardSourceId } from "@bondery/schemas";
import { OUTLOOK_COLUMNS } from "../../lib/import/outlook-csv/columns.js";
import { setGeocoderForTests } from "../../lib/integrations/mapy.js";
import { parseVCardUploadResult } from "../../routes/import/vcard/parser.js";
import { emailValuesOf, loadUpload, phoneNumbersOf } from "./fixtures.js";
import { createOfflineGeocoder } from "./geocoder.js";

const NO_FILES_ERROR = /No files uploaded/u;
const ONE_KIND_ERROR = /Upload one kind of file at a time/u;
const HEADINGS_ERROR = /contacts\.csv: .*In Outlook on the web, open People/u;
const REQUEST_ROW_LIMIT_ERROR =
  /These CSV files have 24,000 rows together\. The limit is 20,000 rows per import\./u;

beforeEach(() => {
  setGeocoderForTests(createOfflineGeocoder());
});

after(() => {
  setGeocoderForTests(null);
});

describe("upload dispatcher: classic Outlook vCard", () => {
  it("detects Outlook and decodes the windows-1250 letters", async () => {
    const result = await parseVCardUploadResult([await loadUpload("outlook/contacts.vcf")]);

    assert.equal(result.detectedSource, "outlook");
    assert.equal(result.dialect.version, "2.1");
    assert.equal(result.contacts.length, 1);
    assert.ok(
      result.contacts[0]?.lastName.includes("Ř"),
      "the Ř is a windows-1250 byte, not a UTF-8 replacement character",
    );
  });

  it("repairs the staff directory name into a first and last name", async () => {
    const { contacts } = await parseVCardUploadResult([await loadUpload("outlook/contacts.vcf")]);
    const [contact] = contacts;

    assert.ok(contact !== undefined);
    assert.equal(contact.firstName, "Ginni");
    assert.equal(contact.lastName, "Řometty");
    assert.equal(contact.middleName, null);
    assert.equal(contact.isValid, true);
    assert.deepEqual(emailValuesOf(contact), ["ginni.rometty@example.com"]);
  });
});

describe("upload dispatcher: Seznam vCard", () => {
  it("is not auto-detected, and holds the two cards of the fixture", async () => {
    const result = await parseVCardUploadResult([await loadUpload("seznam/contacts.vcf")]);

    assert.equal(result.detectedSource, null);
    assert.equal(result.dialect.version, "4.0");
    assert.equal(result.contacts.length, 2);
  });

  it("keeps the family-only name of the first card as it is, with no source hint", async () => {
    const { contacts } = await parseVCardUploadResult([await loadUpload("seznam/contacts.vcf")]);
    const [first, second] = contacts;

    assert.ok(first !== undefined && second !== undefined);
    assert.equal(first.firstName, "");
    assert.equal(first.lastName, "Maya Chen");
    assert.equal(first.isValid, true, "a family name is enough for a valid card");
    assert.equal(second.firstName, "Taylor");
    assert.equal(second.lastName, "Brooks");
  });

  it("splits the name of the first card from the display name when the user picked Seznam", async () => {
    const { contacts, detectedSource } = await parseVCardUploadResult(
      [await loadUpload("seznam/contacts.vcf")],
      null,
      "seznam",
    );
    const [first, second] = contacts;

    assert.ok(first !== undefined && second !== undefined);
    assert.equal(first.firstName, "Maya");
    assert.equal(first.lastName, "Chen");
    assert.equal(second.firstName, "Taylor");
    assert.equal(second.lastName, "Brooks");
    assert.equal(detectedSource, null, "the hint never becomes a detected source");
  });

  it("changes nothing when the picked source is another one", async () => {
    const upload = await loadUpload("seznam/contacts.vcf");
    const names = async (source: VCardSourceId | null) =>
      (await parseVCardUploadResult([upload], null, source)).contacts.map(
        (contact) => `${contact.firstName}|${contact.lastName}`,
      );
    const withoutHint = await names(null);

    for (const source of ["google", "outlook", "apple", "other"] as const) {
      assert.deepEqual(await names(source), withoutHint, source);
    }
  });

  it("keeps the address with an empty region, the phone and the email of the first card", async () => {
    const { contacts } = await parseVCardUploadResult([await loadUpload("seznam/contacts.vcf")]);
    const [contact] = contacts;

    assert.ok(contact !== undefined);
    assert.equal(contact.addresses.length, 1);
    assert.equal(contact.addresses[0]?.addressCity, "London");
    assert.equal(contact.addresses[0]?.addressState, null);
    assert.equal(contact.addresses[0]?.addressPostalCode, "N1 2AB");
    assert.deepEqual(phoneNumbersOf(contact), ["+447700900101"]);
    assert.deepEqual(emailValuesOf(contact), ["maya.chen@example.test"]);
  });

  it("keeps the three phones and two emails of the second card, which has no address", async () => {
    const { contacts } = await parseVCardUploadResult([await loadUpload("seznam/contacts.vcf")]);
    const [, second] = contacts;

    assert.ok(second !== undefined);
    assert.equal(second.addresses.length, 0);
    assert.deepEqual(phoneNumbersOf(second), ["+15550100060", "+15559990061", "+15559990062"]);
    assert.deepEqual(emailValuesOf(second), [
      "taylor.brooks@example.com",
      "jamie.ortega@example.com",
    ]);
  });
});

describe("upload dispatcher: Outlook CSV", () => {
  it("detects Outlook, returns two valid contacts and an empty dialect", async () => {
    const result = await parseVCardUploadResult([await loadUpload("outlook/contacts.csv")]);

    assert.equal(result.detectedSource, "outlook");
    assert.deepEqual(result.dialect, { encoding: null, version: null });
    assert.equal(result.contacts.length, 2);
    assert.ok(result.contacts.every((contact) => contact.isValid));
    assert.deepEqual(
      result.contacts.map((contact) => `${contact.firstName} ${contact.lastName}`),
      ["Elena Parker", "Theo Mářtin"],
    );
  });

  it("reads a CSV by its content, whatever the file name says", async () => {
    const csv = await loadUpload("outlook/contacts.csv", "contacts.vcf");
    const result = await parseVCardUploadResult([csv]);

    assert.equal(result.detectedSource, "outlook");
    assert.equal(result.contacts.length, 2);
  });

  it("reads a vCard by its content, whatever the file name says", async () => {
    const vcard = await loadUpload("outlook/contacts.vcf", "contacts.csv");
    const result = await parseVCardUploadResult([vcard]);

    assert.equal(result.detectedSource, "outlook");
    assert.equal(result.dialect.version, "2.1");
  });

  it("joins the contacts of several CSV files", async () => {
    const result = await parseVCardUploadResult([
      await loadUpload("outlook/contacts.csv", "one.csv"),
      await loadUpload("outlook/contacts.csv", "two.csv"),
    ]);

    assert.equal(result.contacts.length, 4);
  });

  it("counts the rows of all files against the limit, so many small files do not get past it", async () => {
    const header = OUTLOOK_COLUMNS.join(",");
    const row = (index: number) =>
      OUTLOOK_COLUMNS.map((column) => (column === "First Name" ? `Person${index}` : "")).join(",");
    const content = Buffer.from(
      [header, ...Array.from({ length: 12_000 }, (_, index) => row(index))].join("\r\n"),
    );
    const files = [
      { content, fileName: "one.csv" },
      { content, fileName: "two.csv" },
    ];

    await assert.rejects(() => parseVCardUploadResult(files), REQUEST_ROW_LIMIT_ERROR);
  });

  it("fails with the file name and the Outlook on the web hint on unknown headers", async () => {
    const upload = {
      content: Buffer.from("Vorname,Nachname,E-Mail\r\nMira,Voss,mira.voss@example.test"),
      fileName: "contacts.csv",
    };

    await assert.rejects(() => parseVCardUploadResult([upload]), HEADINGS_ERROR);
  });
});

/**
 * Bytes of `Řehoř` in windows-1250. The same bytes in windows-1252 read `Øehoø`. `TextEncoder`
 * writes UTF-8 only, so the test writes the two non-ASCII bytes by hand.
 */
const REHOR_WINDOWS_1250 = Buffer.from([0xd8, 0x65, 0x68, 0x6f, 0xf8]);
const REHOR_UTF8 = Buffer.from("Řehoř", "utf8");
const UTF8_BOM_BYTES = Buffer.from([0xef, 0xbb, 0xbf]);

/** A semicolon CSV as a Czech Windows PC saves it: one row, no BOM, `lastName` as raw bytes. */
function semicolonCsvBytes(lastName: Buffer, bom: Buffer = Buffer.alloc(0)): Buffer {
  const header = Buffer.from(`${OUTLOOK_COLUMNS.join(";")}\r\n`, "latin1");
  const cells = OUTLOOK_COLUMNS.map((column) => {
    if (column === "First Name") {
      return Buffer.from("Jan", "latin1");
    }
    return column === "Last Name" ? lastName : Buffer.alloc(0);
  });
  const row = cells.flatMap((cell, index) => (index === 0 ? [cell] : [Buffer.from(";"), cell]));
  return Buffer.concat([bom, header, ...row]);
}

describe("upload dispatcher: CSV in a legacy code page", () => {
  const csv = (content: Buffer) => [{ content, fileName: "contacts.csv" }];

  it("reads a windows-1250 CSV with the code page of the user's country", async () => {
    const { contacts } = await parseVCardUploadResult(
      csv(semicolonCsvBytes(REHOR_WINDOWS_1250)),
      "CZ",
    );

    assert.equal(contacts[0]?.firstName, "Jan");
    assert.equal(contacts[0]?.lastName, "Řehoř");
  });

  it("reads the same bytes as windows-1252 when the country is unknown", async () => {
    const withCountry = await parseVCardUploadResult(
      csv(semicolonCsvBytes(REHOR_WINDOWS_1250)),
      "CZ",
    );
    const withoutCountry = await parseVCardUploadResult(
      csv(semicolonCsvBytes(REHOR_WINDOWS_1250)),
      null,
    );

    // The limit of the guess: bytes alone cannot tell the code pages apart.
    assert.equal(withoutCountry.contacts[0]?.lastName, "Øehoø");
    assert.notEqual(withoutCountry.contacts[0]?.lastName, withCountry.contacts[0]?.lastName);
  });

  it("leaves a UTF-8 CSV alone, with or without a byte order mark", async () => {
    for (const country of ["CZ", "RU", null]) {
      const plain = await parseVCardUploadResult(csv(semicolonCsvBytes(REHOR_UTF8)), country);
      const withBom = await parseVCardUploadResult(
        csv(semicolonCsvBytes(REHOR_UTF8, UTF8_BOM_BYTES)),
        country,
      );

      assert.equal(plain.contacts[0]?.lastName, "Řehoř", `plain UTF-8, country ${country}`);
      assert.equal(withBom.contacts[0]?.lastName, "Řehoř", `UTF-8 BOM, country ${country}`);
    }
  });

  it("reads the committed fixtures the same way for every country", async () => {
    const fixtures = ["outlook/contacts.vcf", "outlook/contacts.csv", "seznam/contacts.vcf"];

    for (const fixture of fixtures) {
      const names = async (country: string | null) => {
        const { contacts } = await parseVCardUploadResult([await loadUpload(fixture)], country);
        return contacts.map((contact) => `${contact.firstName}|${contact.lastName}`);
      };
      const expected = await names(null);

      assert.equal(expected.length > 0, true, fixture);
      for (const country of ["CZ", "RU", "TR", "DE"]) {
        assert.deepEqual(await names(country), expected, `${fixture} with country ${country}`);
      }
    }
  });
});

describe("upload dispatcher: one kind per request", () => {
  it("refuses a vCard file and a CSV file in the same request", async () => {
    const vcard = await loadUpload("outlook/contacts.vcf");
    const csv = await loadUpload("outlook/contacts.csv");

    await assert.rejects(() => parseVCardUploadResult([vcard, csv]), ONE_KIND_ERROR);
  });

  it("refuses an empty request", async () => {
    await assert.rejects(() => parseVCardUploadResult([]), NO_FILES_ERROR);
  });
});
