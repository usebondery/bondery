/**
 * Reader for an Outlook contacts CSV. It returns prepared contacts, the same shape the vCard
 * reader returns, so preview and commit do not change.
 *
 * Outlook on the web and classic Outlook both export this file: English headers, 63 columns,
 * mostly empty cells. Only English headers are known. Outlook on the web writes English headers
 * in every display language. A file with other headers fails with a message that tells the user
 * to export from Outlook on the web.
 */
import type { VCardPreparedContact } from "@bondery/schemas";
import { parse as parseCsv } from "csv-parse/sync";
import { ContactFileError } from "../contact-file-error.js";
import { type OutlookHeader, recognizeOutlookHeader } from "./columns.js";
import { inferSlashDateOrder } from "./dates.js";
import { mapOutlookRow } from "./map-row.js";

const LINE_BREAK_PATTERN = /\r\n|\r|\n/u;

/**
 * Most data rows one import reads. Each row can trigger several geocoder calls, so the reader
 * refuses a larger file before it does any of that work.
 */
const MAX_OUTLOOK_CSV_ROWS = 20_000;

/**
 * Shown when the header row is not an Outlook one. Outlook on the web writes English headings in
 * every display language, so the fix is to export from Outlook on the web.
 */
const UNRECOGNIZED_HEADER_MESSAGE =
  "This CSV is not an Outlook contacts export that Bondery can read. In Outlook on the web, open People, click Export contacts, and upload that file.";

type CsvRecord = string[];

function countOccurrences(text: string, character: string): number {
  return text.split(character).length - 1;
}

/** A semicolon when the header row has more semicolons than commas (a CSV saved by Czech Excel). */
function detectDelimiter(text: string): "," | ";" {
  const headerLine = text.split(LINE_BREAK_PATTERN, 1)[0] ?? "";
  return countOccurrences(headerLine, ";") > countOccurrences(headerLine, ",") ? ";" : ",";
}

function readRecords(text: string): CsvRecord[] {
  try {
    return parseCsv(text, {
      bom: true,
      delimiter: detectDelimiter(text),
      relax_column_count: true,
      skip_empty_lines: true,
      trim: true,
    }) as CsvRecord[];
  } catch (error) {
    const reason = error instanceof Error ? error.message : "unreadable CSV";
    throw new ContactFileError(`Failed to read the CSV file: ${reason}`, {
      cause: error,
      code: "import_file_invalid",
    });
  }
}

function isEmptyRecord(record: CsvRecord): boolean {
  return record.every((value) => value.length === 0);
}

/** The header row of the first record, or `null` when the text is not an Outlook CSV. */
function readHeader(records: CsvRecord[]): OutlookHeader | null {
  const [headerRow] = records;
  return headerRow === undefined ? null : recognizeOutlookHeader(headerRow);
}

/**
 * True when the decoded text starts with an Outlook CSV header row.
 * The upload dispatcher uses it to tell an Outlook CSV from a file of another kind.
 */
function isOutlookCsv(text: string): boolean {
  const headerLine = text.split(LINE_BREAK_PATTERN, 1)[0] ?? "";
  if (headerLine.length === 0) {
    return false;
  }
  try {
    return readHeader(readRecords(headerLine)) !== null;
  } catch {
    return false;
  }
}

/**
 * Refuses a row count above the limit, with a message the user can act on.
 *
 * @param rowCount Data rows read so far.
 * @param scope Whether the count is one file or all files of the request, for the message.
 * @throws ContactFileError `import_row_limit_exceeded` when `rowCount` is above
 *   `MAX_OUTLOOK_CSV_ROWS`.
 */
function assertWithinRowLimit(rowCount: number, scope: "file" | "request"): void {
  if (rowCount <= MAX_OUTLOOK_CSV_ROWS) {
    return;
  }
  const format = new Intl.NumberFormat("en-US");
  const subject =
    scope === "file"
      ? `This CSV file has ${format.format(rowCount)} rows.`
      : `These CSV files have ${format.format(rowCount)} rows together.`;
  throw new ContactFileError(
    `${subject} The limit is ${format.format(MAX_OUTLOOK_CSV_ROWS)} rows per import. Split the file into smaller files and import them one by one.`,
    { code: "import_row_limit_exceeded" },
  );
}

/** The raw `Birthday` and `Anniversary` cells of every data row, for the slash-date decision. */
function* dateCells(rows: CsvRecord[], header: OutlookHeader): Generator<string> {
  for (const column of ["Birthday", "Anniversary"] as const) {
    const index = header.indexByColumn.get(column);
    if (index === undefined) {
      continue;
    }
    for (const row of rows) {
      yield row[index] ?? "";
    }
  }
}

/**
 * Reads the text of an Outlook contacts CSV.
 *
 * The delimiter is a comma, or a semicolon when the header row has more semicolons. Rows with no
 * value in any cell are skipped. A row is valid when it has a first or last name, after the
 * directory-name repair. The order of slash dates (`4/5/1990`) is decided once, from all the dates
 * in the file.
 *
 * @param text Decoded file text.
 * @param defaultCountry ISO country used to split national phone numbers.
 * @throws ContactFileError `import_file_invalid` when the CSV is malformed,
 *   `import_csv_unrecognized` when the header row is not an Outlook one, and
 *   `import_row_limit_exceeded` when the file has more than `MAX_OUTLOOK_CSV_ROWS` rows.
 */
function parseOutlookCsv(text: string, defaultCountry: string | null): VCardPreparedContact[] {
  const records = readRecords(text);
  const header = readHeader(records);
  if (header === null) {
    throw new ContactFileError(UNRECOGNIZED_HEADER_MESSAGE, { code: "import_csv_unrecognized" });
  }

  const rows = records.slice(1).filter((record) => !isEmptyRecord(record));
  assertWithinRowLimit(rows.length, "file");

  const slashOrder = inferSlashDateOrder(dateCells(rows, header));
  return rows.map((record) =>
    mapOutlookRow(
      (column) => {
        const index = header.indexByColumn.get(column);
        return index === undefined ? "" : (record[index] ?? "");
      },
      defaultCountry,
      slashOrder,
    ),
  );
}

export { assertWithinRowLimit, isOutlookCsv, MAX_OUTLOOK_CSV_ROWS, parseOutlookCsv };
