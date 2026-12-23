/**
 * Builders for synthetic Outlook CSV text, shared by the Outlook CSV reader tests. The people are
 * made up. A line holds all 63 columns, with the given cells filled and the rest empty.
 */
import assert from "node:assert/strict";
import { OUTLOOK_COLUMNS, type OutlookColumn } from "../../lib/import/outlook-csv/columns.js";
import { parseOutlookCsv } from "../../lib/import/outlook-csv/index.js";

const CSV_NEEDS_QUOTING = /[",\n;]/u;

type Row = Partial<Record<OutlookColumn, string>>;

function csvCell(value: string): string {
  return CSV_NEEDS_QUOTING.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

/** A full 63-column CSV line, with the given cells filled and the rest empty. */
function csvLine(row: Row, delimiter = ","): string {
  return OUTLOOK_COLUMNS.map((column) => csvCell(row[column] ?? "")).join(delimiter);
}

function headerLine(delimiter = ","): string {
  return OUTLOOK_COLUMNS.join(delimiter);
}

/** A whole CSV text with CRLF line breaks, as Outlook writes it. */
function csvText(rows: Row[], delimiter = ","): string {
  return [headerLine(delimiter), ...rows.map((row) => csvLine(row, delimiter))].join("\r\n");
}

/** Parses one synthetic row and returns its only contact. */
function parseOne(row: Row, defaultCountry: string | null = null) {
  const contacts = parseOutlookCsv(csvText([row]), defaultCountry);
  assert.equal(contacts.length, 1);
  const [contact] = contacts;
  assert.ok(contact !== undefined);
  return contact;
}

export type { Row };
export { csvLine, csvText, headerLine, parseOne };
