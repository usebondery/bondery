/**
 * Layer 2: the Outlook CSV reader decides the slash-date order once per file, refuses a file with
 * too many rows, and repairs a directory name only when a title confirms it.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseOutlookCsv } from "../../lib/import/outlook-csv/index.js";
import { csvLine, csvText, parseOne, type Row } from "./outlook-csv-builders.js";

const ROW_LIMIT_ERROR =
  /This CSV file has 20,001 rows\. The limit is 20,000 rows per import\. Split the file/u;
const ASKS_FOR_ENGLISH_HEADINGS = /with English column headings/u;

describe("outlook csv reader: unknown header message", () => {
  it("does not tell the user to ask Outlook for English column headings", () => {
    const text = "Vorname,Nachname,E-Mail\r\nMira,Voss,mira.voss@example.test";

    assert.throws(
      () => parseOutlookCsv(text, null),
      (error: Error) => !ASKS_FOR_ENGLISH_HEADINGS.test(error.message),
    );
  });
});

/** The birthdays of a file with one row per date, in file order. */
function birthdaysOf(birthdays: string[], anniversaries: string[] = []): (string | undefined)[] {
  const rows = birthdays.map((birthday, index) => ({
    Anniversary: anniversaries[index] ?? "",
    Birthday: birthday,
    "First Name": `Person${index}`,
  }));
  return parseOutlookCsv(csvText(rows), null).map((contact) => contact.importantDates?.[0]?.date);
}

describe("outlook csv reader: slash date order", () => {
  it("reads the whole file day first when one date has a first part above 12", () => {
    assert.deepEqual(birthdaysOf(["04/05/1990", "23/04/1985"]), ["1990-05-04", "1985-04-23"]);
  });

  it("reads the whole file month first when one date has a second part above 12", () => {
    assert.deepEqual(birthdaysOf(["04/05/1990", "04/23/1985"]), ["1990-04-05", "1985-04-23"]);
  });

  it("reads month first when no date decides the order", () => {
    assert.deepEqual(birthdaysOf(["04/05/1990", "03/06/1985"]), ["1990-04-05", "1985-03-06"]);
  });

  it("lets an anniversary decide the order for the birthdays", () => {
    const rows = [{ Anniversary: "25/12/2010", Birthday: "04/05/1990", "First Name": "Mira" }];
    const [contact] = parseOutlookCsv(csvText(rows), null);

    assert.deepEqual(contact?.importantDates, [
      { date: "1990-05-04", note: null, type: "birthday" },
      { date: "2010-12-25", note: null, type: "anniversary" },
    ]);
  });

  it("falls back to month first, without an error, when two dates disagree", () => {
    // 23/04 proves day first. 04/23 proves month first. A merged file can hold both.
    const dates = birthdaysOf(["23/04/1985", "04/23/1990", "04/05/1990"]);

    assert.deepEqual(dates, [undefined, "1990-04-23", "1990-04-05"]);
  });

  it("keeps a dotted date day first in a month-first file", () => {
    assert.deepEqual(birthdaysOf(["04/23/1990", "05.04.1985"]), ["1990-04-23", "1985-04-05"]);
  });
});

describe("outlook csv reader: row limit", () => {
  function rowsOf(count: number): Row[] {
    return Array.from({ length: count }, (_, index) => ({ "First Name": `Person${index}` }));
  }

  it("reads a file that holds exactly 20,000 rows", () => {
    assert.equal(parseOutlookCsv(csvText(rowsOf(20_000)), null).length, 20_000);
  });

  it("refuses a file with more rows, and says how many it has and what to do", () => {
    assert.throws(() => parseOutlookCsv(csvText(rowsOf(20_001)), null), ROW_LIMIT_ERROR);
  });

  it("does not count empty rows", () => {
    const text = [csvText(rowsOf(2)), csvLine({}), csvLine({})].join("\r\n");

    assert.equal(parseOutlookCsv(text, null).length, 2);
  });
});

describe("outlook csv reader: directory name repair", () => {
  it("repairs a one-token family name when a Title confirms the given slot is a title", () => {
    const contact = parseOne({ "First Name": "MSc", "Last Name": "Novak", Title: "Bc." });

    assert.equal(contact.firstName, "");
    assert.equal(contact.lastName, "Novak");
  });

  it("repairs a one-token family name when a Suffix confirms it", () => {
    const contact = parseOne({ "First Name": "MSc", "Last Name": "Novak", Suffix: "Ph.D." });

    assert.equal(contact.firstName, "");
    assert.equal(contact.lastName, "Novak");
  });

  it("keeps a real name that looks like a title when there is no Title or Suffix", () => {
    const contact = parseOne({ "First Name": "Ma", "Last Name": "Li" });

    assert.equal(contact.firstName, "Ma");
    assert.equal(contact.lastName, "Li");
  });

  it("still repairs a two-token family name with no Title or Suffix", () => {
    const contact = parseOne({ "First Name": "MSc", "Last Name": "Jan Novak" });

    assert.equal(contact.firstName, "Jan");
    assert.equal(contact.lastName, "Novak");
  });
});
