/**
 * Layer 1: the upload dispatcher picks a reader per file and holds one kind per request.
 *
 * The dispatcher is built from a list of readers, so these tests use the real list and a list with
 * a fake third reader. No database and no geocoder: `read` returns contacts before enrichment.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { outlookCsvReader } from "../../routes/import/vcard/outlook-csv-reader.js";
import { createUploadDispatcher } from "../../routes/import/vcard/parser.js";
import { UPLOAD_READERS } from "../../routes/import/vcard/readers.js";
import type { UploadReader } from "../../routes/import/vcard/reading.js";
import { vCardReader } from "../../routes/import/vcard/vcard-reader.js";
import { NO_UPLOAD_CONTEXT } from "./fixtures.js";
import { csvText } from "./outlook-csv-builders.js";

const NO_FILES_ERROR = /No files uploaded/u;
const CAPITALS_NOT_OUTLOOK_ERROR = /NOTES\.CSV: This CSV is not an Outlook contacts export/u;
const ANY_INVALID_VCARD_ERROR = /invalid vCard format/u;
const ONE_KIND_ERROR = /Upload one kind of file at a time/u;
const NOT_OUTLOOK_ERROR = /notes\.csv: This CSV is not an Outlook contacts export/u;
const INVALID_VCARD_ERROR =
  /Failed to parse (?:notes\.vcf|notes\.txt|notes\.bin): invalid vCard format/u;

const VCARD_TEXT = "BEGIN:VCARD\r\nVERSION:3.0\r\nN:Novak;Jan;;;\r\nFN:Jan Novak\r\nEND:VCARD\r\n";
const OUTLOOK_CSV_TEXT = csvText([
  { "E-mail Address": "ada@example.com", "First Name": "Ada", "Last Name": "Lovelace" },
]);
const NOT_A_CONTACTS_FILE_TEXT = "name,email\nAda,ada@example.com\n";
const FAKE_CONTENT_PREFIX = "FAKE-CONTACTS";

function upload(fileName: string, text: string) {
  return { content: Buffer.from(text, "utf8"), fileName };
}

/** A third format, defined only here, to prove a reader needs no change in the dispatcher. */
const fakeReader: UploadReader = {
  claims: (file) => file.text.startsWith(FAKE_CONTENT_PREFIX),
  extensions: [".fake"],
  kind: "fake",
  label: "Fake",
  read: (files) => ({
    contacts: [],
    detectedSource: "seznam",
    dialect: { encoding: "fake-encoding", version: String(files.length) },
  }),
};

const realDispatcher = createUploadDispatcher(UPLOAD_READERS);
const extendedDispatcher = createUploadDispatcher([vCardReader, outlookCsvReader, fakeReader]);

describe("upload dispatcher: the real reader list", () => {
  it("lists the vCard reader first, as the fallback", () => {
    assert.equal(UPLOAD_READERS[0], vCardReader);
    assert.deepEqual(
      UPLOAD_READERS.map((reader) => reader.kind),
      ["vcard", "outlook-csv"],
    );
  });
});

describe("upload dispatcher: content beats the file name", () => {
  it("reads a vCard named .csv as a vCard", () => {
    const reading = realDispatcher.read([upload("contacts.csv", VCARD_TEXT)], NO_UPLOAD_CONTEXT);

    assert.equal(reading.contacts.length, 1);
    assert.equal(reading.contacts[0]?.firstName, "Jan");
    assert.equal(reading.dialect.version, "3.0");
  });

  it("reads an Outlook CSV named .vcf or .txt as an Outlook CSV", () => {
    for (const fileName of ["contacts.vcf", "contacts.txt", "contacts"]) {
      const reading = realDispatcher.read([upload(fileName, OUTLOOK_CSV_TEXT)], NO_UPLOAD_CONTEXT);

      assert.equal(reading.detectedSource, "outlook", fileName);
      assert.deepEqual(reading.dialect, { encoding: null, version: null }, fileName);
      assert.equal(reading.contacts[0]?.lastName, "Lovelace", fileName);
    }
  });

  it("takes the source and dialect from the reader, not from the dispatcher", () => {
    const vcard = realDispatcher.read([upload("a.vcf", VCARD_TEXT)], NO_UPLOAD_CONTEXT);
    const csv = realDispatcher.read([upload("a.csv", OUTLOOK_CSV_TEXT)], NO_UPLOAD_CONTEXT);

    assert.equal(vcard.detectedSource, null);
    assert.equal(csv.detectedSource, "outlook");
  });
});

describe("upload dispatcher: the extension breaks the tie", () => {
  it("sends a .csv that is not an Outlook CSV to the Outlook reader's error", () => {
    assert.throws(
      () => realDispatcher.read([upload("notes.csv", NOT_A_CONTACTS_FILE_TEXT)], NO_UPLOAD_CONTEXT),
      NOT_OUTLOOK_ERROR,
    );
  });

  it("sends a .csv name in capitals the same way", () => {
    assert.throws(
      () => realDispatcher.read([upload("NOTES.CSV", NOT_A_CONTACTS_FILE_TEXT)], NO_UPLOAD_CONTEXT),
      CAPITALS_NOT_OUTLOOK_ERROR,
    );
  });

  it("sends a .vcf or any other unclaimed file to the vCard reader's error", () => {
    for (const fileName of ["notes.vcf", "notes.txt", "notes.bin"]) {
      assert.throws(
        () => realDispatcher.read([upload(fileName, NOT_A_CONTACTS_FILE_TEXT)], NO_UPLOAD_CONTEXT),
        INVALID_VCARD_ERROR,
        fileName,
      );
    }
  });
});

describe("upload dispatcher: one kind per request", () => {
  it("refuses a mixed request and names both kinds", () => {
    const files = [upload("a.vcf", VCARD_TEXT), upload("b.csv", OUTLOOK_CSV_TEXT)];

    assert.throws(
      () => realDispatcher.read(files, NO_UPLOAD_CONTEXT),
      (error: unknown) =>
        error instanceof Error &&
        ONE_KIND_ERROR.test(error.message) &&
        error.message.includes("vCard") &&
        error.message.includes("Outlook CSV"),
    );
  });

  it("refuses a request with no files", () => {
    assert.throws(() => realDispatcher.read([], NO_UPLOAD_CONTEXT), NO_FILES_ERROR);
  });

  it("reads several files of one kind in one request", () => {
    const reading = realDispatcher.read(
      [upload("a.vcf", VCARD_TEXT), upload("b.vcf", VCARD_TEXT)],
      NO_UPLOAD_CONTEXT,
    );

    assert.equal(reading.contacts.length, 2);
  });
});

describe("upload dispatcher: a registered reader needs no change in the dispatcher", () => {
  it("lets a third reader claim a file by its content", () => {
    const reading = extendedDispatcher.read(
      [upload("contacts.txt", `${FAKE_CONTENT_PREFIX}\n`)],
      NO_UPLOAD_CONTEXT,
    );

    assert.equal(reading.detectedSource, "seznam");
    assert.deepEqual(reading.dialect, { encoding: "fake-encoding", version: "1" });
  });

  it("lets a third reader receive a file by its extension", () => {
    const reading = extendedDispatcher.read(
      [upload("contacts.fake", "not claimed")],
      NO_UPLOAD_CONTEXT,
    );

    assert.equal(reading.dialect.encoding, "fake-encoding");
  });

  it("still lets the first listed reader that claims a file win", () => {
    const greedy: UploadReader = {
      ...fakeReader,
      claims: () => true,
      kind: "greedy",
      label: "Greedy",
    };
    const dispatcher = createUploadDispatcher([vCardReader, greedy, outlookCsvReader]);

    assert.equal(
      dispatcher.read([upload("a.vcf", VCARD_TEXT)], NO_UPLOAD_CONTEXT).contacts.length,
      1,
    );
    assert.equal(
      dispatcher.read([upload("a.csv", OUTLOOK_CSV_TEXT)], NO_UPLOAD_CONTEXT).detectedSource,
      "seznam",
    );
  });

  it("refuses a third kind mixed with another and names its label", () => {
    const files = [upload("a.vcf", VCARD_TEXT), upload("b.txt", FAKE_CONTENT_PREFIX)];

    assert.throws(
      () => extendedDispatcher.read(files, NO_UPLOAD_CONTEXT),
      (error: unknown) =>
        error instanceof Error &&
        ONE_KIND_ERROR.test(error.message) &&
        error.message.includes("vCard and Fake"),
    );
  });

  it("leaves the real dispatcher unaware of the third reader", () => {
    assert.throws(
      () =>
        realDispatcher.read(
          [upload("contacts.fake", `${FAKE_CONTENT_PREFIX}\n`)],
          NO_UPLOAD_CONTEXT,
        ),
      ANY_INVALID_VCARD_ERROR,
    );
  });
});
