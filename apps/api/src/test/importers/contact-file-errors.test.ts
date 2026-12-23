/**
 * Layer 1: every user-fixable problem in a contacts upload throws a `ContactFileError` with its
 * own catalog code. The dispatcher and the readers decide the code. A bug is never one of these,
 * so it reaches the route as a plain error and becomes a 500.
 *
 * No database and no geocoder: `read` returns contacts before enrichment.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ContactFileError } from "../../lib/import/contact-file-error.js";
import { MAX_OUTLOOK_CSV_ROWS } from "../../lib/import/outlook-csv/index.js";
import { createUploadDispatcher } from "../../routes/import/vcard/parser.js";
import { UPLOAD_READERS } from "../../routes/import/vcard/readers.js";
import type { UploadReader } from "../../routes/import/vcard/reading.js";
import { vCardReader } from "../../routes/import/vcard/vcard-reader.js";
import { NO_UPLOAD_CONTEXT } from "./fixtures.js";
import { csvLine, csvText, headerLine } from "./outlook-csv-builders.js";

const VCARD_TEXT = "BEGIN:VCARD\r\nVERSION:3.0\r\nN:Novak;Jan;;;\r\nFN:Jan Novak\r\nEND:VCARD\r\n";
const OUTLOOK_CSV_TEXT = csvText([
  { "E-mail Address": "ada@example.com", "First Name": "Ada", "Last Name": "Lovelace" },
]);

const dispatcher = createUploadDispatcher(UPLOAD_READERS);

function upload(fileName: string, text: string) {
  return { content: Buffer.from(text, "utf8"), fileName };
}

/** A matcher for `assert.throws`: a `ContactFileError` with this code. */
function contactFileError(code: ContactFileError["code"]) {
  return (error: unknown): boolean => {
    assert.ok(error instanceof ContactFileError, `expected a ContactFileError, got ${error}`);
    assert.equal(error.code, code);
    assert.ok(error.message.length > 0, "the error carries an English message");
    return true;
  };
}

/** `count` data rows, each with a first name only. */
function csvWithRows(count: number): string {
  const rows = Array.from({ length: count }, (_, index) => csvLine({ "First Name": `P${index}` }));
  return [headerLine(), ...rows].join("\r\n");
}

describe("contact file errors: import_file_invalid", () => {
  it("is the code for a request with no files", () => {
    assert.throws(
      () => dispatcher.read([], NO_UPLOAD_CONTEXT),
      contactFileError("import_file_invalid"),
    );
  });

  it("is the code for a vCard that does not parse", () => {
    const broken = "BEGIN:VCARD\r\nVERSION:3.0\r\nFN:Jan Novak\r\n";

    assert.throws(
      () => dispatcher.read([upload("broken.vcf", broken)], NO_UPLOAD_CONTEXT),
      contactFileError("import_file_invalid"),
    );
  });

  it("is the code for a file that is no contacts file and has a .vcf name", () => {
    assert.throws(
      () => dispatcher.read([upload("notes.vcf", "just some text")], NO_UPLOAD_CONTEXT),
      contactFileError("import_file_invalid"),
    );
  });

  it("is the code for a CSV with an unterminated quote", () => {
    const malformed = `${csvText([{ "First Name": "Ada" }])}\r\n"Open quote,never closed`;

    assert.throws(
      () => dispatcher.read([upload("contacts.csv", malformed)], NO_UPLOAD_CONTEXT),
      contactFileError("import_file_invalid"),
    );
  });

  it("keeps the failing parser error as the cause", () => {
    assert.throws(
      () =>
        dispatcher.read(
          [upload("broken.vcf", "BEGIN:VCARD\r\nVERSION:3.0\r\n")],
          NO_UPLOAD_CONTEXT,
        ),
      (error: unknown) => error instanceof ContactFileError && error.cause instanceof Error,
    );
  });
});

describe("contact file errors: import_csv_unrecognized", () => {
  it("is the code for a CSV that is not an Outlook export", () => {
    assert.throws(
      () =>
        dispatcher.read(
          [upload("notes.csv", "name,email\nAda,ada@example.com\n")],
          NO_UPLOAD_CONTEXT,
        ),
      contactFileError("import_csv_unrecognized"),
    );
  });

  it("is the code for an Outlook CSV with German column headings", () => {
    const german = "Vorname,Nachname,E-Mail-Adresse\r\nMira,Voss,mira.voss@example.test";

    assert.throws(
      () => dispatcher.read([upload("kontakte.csv", german)], NO_UPLOAD_CONTEXT),
      contactFileError("import_csv_unrecognized"),
    );
  });
});

describe("contact file errors: import_file_kinds_mixed", () => {
  it("is the code for one request that holds a vCard and a CSV", () => {
    const files = [upload("a.vcf", VCARD_TEXT), upload("b.csv", OUTLOOK_CSV_TEXT)];

    assert.throws(
      () => dispatcher.read(files, NO_UPLOAD_CONTEXT),
      contactFileError("import_file_kinds_mixed"),
    );
  });
});

describe("contact file errors: import_row_limit_exceeded", () => {
  it("is the code for one CSV with more rows than the limit", () => {
    const text = csvWithRows(MAX_OUTLOOK_CSV_ROWS + 1);

    assert.throws(
      () => dispatcher.read([upload("big.csv", text)], NO_UPLOAD_CONTEXT),
      contactFileError("import_row_limit_exceeded"),
    );
  });

  it("is the code for several CSV files that pass the limit together", () => {
    const half = csvWithRows(MAX_OUTLOOK_CSV_ROWS / 2 + 1);
    const files = [upload("one.csv", half), upload("two.csv", half)];

    assert.throws(
      () => dispatcher.read(files, NO_UPLOAD_CONTEXT),
      contactFileError("import_row_limit_exceeded"),
    );
  });

  it("accepts a CSV with exactly the limit of rows", () => {
    const reading = dispatcher.read(
      [upload("full.csv", csvWithRows(MAX_OUTLOOK_CSV_ROWS))],
      NO_UPLOAD_CONTEXT,
    );

    assert.equal(reading.contacts.length, MAX_OUTLOOK_CSV_ROWS);
  });
});

describe("contact file errors: a bug is not a contact file error", () => {
  it("lets an unexpected reader error through unchanged", () => {
    const bug = new TypeError("Cannot read properties of undefined (reading 'x')");
    const brokenReader: UploadReader = {
      ...vCardReader,
      read: () => {
        throw bug;
      },
    };
    const brokenDispatcher = createUploadDispatcher([brokenReader]);

    assert.throws(
      () => brokenDispatcher.read([upload("a.vcf", VCARD_TEXT)], NO_UPLOAD_CONTEXT),
      (error: unknown) => error === bug && !(error instanceof ContactFileError),
    );
  });

  it("does not turn a bug in the Outlook CSV mapping into a contact file error", () => {
    const failing = createUploadDispatcher([
      vCardReader,
      {
        claims: () => true,
        extensions: [".csv"],
        kind: "failing-csv",
        label: "Failing CSV",
        read: () => {
          throw new RangeError("Invalid array length");
        },
      },
    ]);

    assert.throws(
      () => failing.read([upload("a.csv", OUTLOOK_CSV_TEXT)], NO_UPLOAD_CONTEXT),
      (error: unknown) => error instanceof RangeError && !(error instanceof ContactFileError),
    );
  });
});
