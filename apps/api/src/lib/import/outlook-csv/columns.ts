/**
 * The columns of an Outlook contacts CSV and the rule that recognizes one by its header row.
 *
 * Outlook writes the header text in the language of the app. Only English is known today. The
 * matcher reads `HEADER_LOCALES`, so a new language is one more map from its header text to the
 * English column name. Nothing else changes.
 */

/** All 63 columns of the Outlook CSV export, in file order. The names are the English headers. */
const OUTLOOK_COLUMNS = [
  "First Name",
  "Middle Name",
  "Last Name",
  "Title",
  "Suffix",
  "Nickname",
  "Given Yomi",
  "Surname Yomi",
  "E-mail Address",
  "E-mail 2 Address",
  "E-mail 3 Address",
  "Home Phone",
  "Home Phone 2",
  "Business Phone",
  "Business Phone 2",
  "Mobile Phone",
  "Car Phone",
  "Other Phone",
  "Primary Phone",
  "Pager",
  "Business Fax",
  "Home Fax",
  "Other Fax",
  "Company Main Phone",
  "Callback",
  "Radio Phone",
  "Telex",
  "TTY/TDD Phone",
  "IMAddress",
  "Job Title",
  "Department",
  "Company",
  "Office Location",
  "Manager's Name",
  "Assistant's Name",
  "Assistant's Phone",
  "Company Yomi",
  "Business Street",
  "Business City",
  "Business State",
  "Business Postal Code",
  "Business Country/Region",
  "Home Street",
  "Home City",
  "Home State",
  "Home Postal Code",
  "Home Country/Region",
  "Other Street",
  "Other City",
  "Other State",
  "Other Postal Code",
  "Other Country/Region",
  "Personal Web Page",
  "Spouse",
  "Schools",
  "Hobby",
  "Location",
  "Web Page",
  "Birthday",
  "Anniversary",
  "Notes",
] as const;

type OutlookColumn = (typeof OUTLOOK_COLUMNS)[number];

/** A header row must hold these columns. */
const REQUIRED_COLUMNS: readonly OutlookColumn[] = ["First Name", "Last Name", "E-mail Address"];

/** A header row must hold at least this many known columns. */
const MIN_KNOWN_COLUMNS = 10;

const BOM_PATTERN = /^\uFEFF/u;

/** A header text, lower-cased and trimmed, as the key of a locale map. */
function headerKey(text: string): string {
  return text.replace(BOM_PATTERN, "").trim().toLowerCase();
}

const ENGLISH_HEADERS: ReadonlyMap<string, OutlookColumn> = new Map(
  OUTLOOK_COLUMNS.map((column) => [headerKey(column), column]),
);

/** Header text to column name, one map per language. Add a language here. */
const HEADER_LOCALES: readonly ReadonlyMap<string, OutlookColumn>[] = [ENGLISH_HEADERS];

/** The column a header text names, or `null` when no known language has it. */
function resolveColumn(text: string): OutlookColumn | null {
  const key = headerKey(text);
  for (const locale of HEADER_LOCALES) {
    const column = locale.get(key);
    if (column !== undefined) {
      return column;
    }
  }
  return null;
}

/** The columns of a recognized header row, by position. Unknown columns are not listed. */
interface OutlookHeader {
  /** First cell index of each known column. */
  indexByColumn: ReadonlyMap<OutlookColumn, number>;
}

/**
 * Reads a header row.
 *
 * @returns The position of each known column, or `null` when the row is not an Outlook header:
 *   a required column is missing, or fewer than `MIN_KNOWN_COLUMNS` columns are known.
 */
function recognizeOutlookHeader(cells: readonly string[]): OutlookHeader | null {
  const indexByColumn = new Map<OutlookColumn, number>();
  cells.forEach((text, index) => {
    const column = resolveColumn(text);
    if (column !== null && !indexByColumn.has(column)) {
      indexByColumn.set(column, index);
    }
  });

  const hasRequired = REQUIRED_COLUMNS.every((column) => indexByColumn.has(column));
  if (!hasRequired || indexByColumn.size < MIN_KNOWN_COLUMNS) {
    return null;
  }
  return { indexByColumn };
}

export type { OutlookColumn, OutlookHeader };
export { OUTLOOK_COLUMNS, recognizeOutlookHeader };
