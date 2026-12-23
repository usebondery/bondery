/**
 * RFC 4180 CSV parse and stringify for the sample-data anonymizer.
 *
 * The tests package must not depend on `csv-parse`. This helper only needs to round-trip a
 * Thunderbird address-book export: quoted fields, doubled quotes, and the source line ending.
 */

const BYTE_ORDER_MARK = /^\uFEFF/u;
const CRLF = "\r\n";
const NEEDS_QUOTING = /[",\n\r]/u;

/** Thunderbird Address Book English CSV headers, in export order. */
export const THUNDERBIRD_CSV_HEADERS = [
  "First Name",
  "Last Name",
  "Display Name",
  "Nickname",
  "Primary Email",
  "Secondary Email",
  "Screen Name",
  "Work Phone",
  "Home Phone",
  "Fax Number",
  "Pager Number",
  "Mobile Number",
  "Home Address",
  "Home Address 2",
  "Home City",
  "Home State",
  "Home ZipCode",
  "Home Country",
  "Work Address",
  "Work Address 2",
  "Work City",
  "Work State",
  "Work ZipCode",
  "Work Country",
  "Job Title",
  "Department",
  "Organization",
  "Web Page 1",
  "Web Page 2",
  "Birth Year",
  "Birth Month",
  "Birth Day",
  "Custom 1",
  "Custom 2",
  "Custom 3",
  "Custom 4",
  "Notes",
];

/** The newline the source file uses. A CRLF file stays CRLF. An LF file stays LF. */
export function sourceLineEnding(text) {
  const crlfAt = text.indexOf(CRLF);
  const lfAt = text.indexOf("\n");
  if (crlfAt !== -1 && (lfAt === -1 || crlfAt <= lfAt)) {
    return CRLF;
  }
  return "\n";
}

/**
 * Parses RFC 4180 CSV text into header names and data rows.
 *
 * @param {string} text Raw CSV, optionally with a BOM.
 * @returns {{ byteOrderMark: boolean, headers: string[], lineEnding: string, records: string[][], trailingNewline: string }}
 */
export function parseCsv(text) {
  const lineEnding = sourceLineEnding(text);
  const trailingNewline = text.endsWith(lineEnding) ? lineEnding : "";
  const byteOrderMark = BYTE_ORDER_MARK.test(text);
  const body = text.replace(BYTE_ORDER_MARK, "");
  const records = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let index = 0; index < body.length; index += 1) {
    const character = body[index];
    if (inQuotes) {
      if (character === '"') {
        if (body[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
        continue;
      }
      field += character;
      continue;
    }
    if (character === '"') {
      inQuotes = true;
      continue;
    }
    if (character === ",") {
      row.push(field);
      field = "";
      continue;
    }
    if (character === "\r") {
      continue;
    }
    if (character === "\n") {
      row.push(field);
      records.push(row);
      row = [];
      field = "";
      continue;
    }
    field += character;
  }

  if (inQuotes || field.length > 0 || row.length > 0) {
    row.push(field);
    records.push(row);
  }

  if (records.length === 0) {
    throw new Error("CSV has no header row");
  }

  const [headerRow, ...dataRows] = records;
  return { byteOrderMark, headers: headerRow, lineEnding, records: dataRows, trailingNewline };
}

/** Quotes a CSV field when it holds a comma, a quote, or a newline. */
export function csvField(value) {
  if (NEEDS_QUOTING.test(value)) {
    return `"${value.replaceAll('"', '""')}"`;
  }
  return value;
}

/**
 * Writes headers and records as RFC 4180 CSV, using the source line ending.
 *
 * Short rows are padded so every record has one cell per header. Extra cells are kept. A source
 * BOM stays: Outlook writes one, and a reader that needs it would fail on a fixture without it.
 *
 * @param {{ byteOrderMark?: boolean, headers: string[], lineEnding: string, records: string[][], trailingNewline: string }} parsed
 * @returns {string}
 */
export function stringifyCsv(parsed) {
  const width = parsed.headers.length;
  const lines = [
    parsed.headers.map(csvField).join(","),
    ...parsed.records.map((row) => {
      const cells = row.slice();
      while (cells.length < width) {
        cells.push("");
      }
      return cells.map((cell) => csvField(cell ?? "")).join(",");
    }),
  ];
  const mark = parsed.byteOrderMark === true ? "﻿" : "";
  return `${mark}${lines.join(parsed.lineEnding)}${parsed.trailingNewline}`;
}

/**
 * One occupancy mask per record: `0` for an empty (trimmed) cell, `1` for a filled cell.
 *
 * @param {string[][]} records
 * @param {number} width
 * @returns {string[]}
 */
export function occupancyMask(records, width) {
  return records.map((row) => {
    const cells = [];
    for (let index = 0; index < width; index += 1) {
      const cell = row[index] ?? "";
      cells.push(cell.trim() === "" ? "0" : "1");
    }
    return cells.join("");
  });
}
