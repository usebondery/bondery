import { toIsoDate } from "../prepared-contact.js";

const ISO_PATTERN = /^(?<year>\d{4})-(?<month>\d{1,2})-(?<day>\d{1,2})(?:$|[T\s])/u;
const SLASH_PATTERN = /^(?<first>\d{1,2})\/(?<second>\d{1,2})\/(?<year>\d{4})$/u;
const DOT_PATTERN = /^(?<day>\d{1,2})\.\s*(?<month>\d{1,2})\.\s*(?<year>\d{4})$/u;

/** Outlook writes a year before 1900 (and `0/0/00`) for "no date". */
const MIN_YEAR = 1900;
/** Outlook also writes the year 4501 for "no date". No real birthday or anniversary is this late. */
const MAX_YEAR = 3000;
/** The largest month number. A slash part above it can only be a day. */
const MAX_MONTH = 12;

/**
 * Which part of a slash date comes first. A US Outlook writes `M/D/YYYY`. An English (UK) or
 * French Outlook writes `D/M/YYYY`. The file does not say which, so `inferSlashDateOrder` reads it
 * from the dates in the file.
 */
type SlashDateOrder = "day-first" | "month-first";

interface DateParts {
  day: string;
  month: string;
  year: string;
}

function matchParts(raw: string, slashOrder: SlashDateOrder): DateParts | null {
  const iso = ISO_PATTERN.exec(raw)?.groups ?? DOT_PATTERN.exec(raw)?.groups;
  if (iso !== undefined) {
    const { day, month, year } = iso;
    return day === undefined || month === undefined || year === undefined
      ? null
      : { day, month, year };
  }

  const { first, second, year } = SLASH_PATTERN.exec(raw)?.groups ?? {};
  if (first === undefined || second === undefined || year === undefined) {
    return null;
  }
  return slashOrder === "day-first"
    ? { day: first, month: second, year }
    : { day: second, month: first, year };
}

/** True when the day exists in that month and year. It rejects 31 February. */
function isRealCalendarDate(year: number, month: number, day: number): boolean {
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

/**
 * Decides the order of the slash dates in one file, from all of its date cells.
 *
 * A first part above 12 can only be a day, so that cell proves the file is day first. A second part
 * above 12 proves it is month first. When no cell proves anything, or two cells prove opposite
 * orders (a file merged from two exports), the order is month first, as in a US export. The
 * choice is per file, so every date of a file is read the same way. Cells that are not slash dates
 * take no part.
 *
 * @param cells The raw `Birthday` and `Anniversary` cells of every row.
 */
function inferSlashDateOrder(cells: Iterable<string>): SlashDateOrder {
  let dayFirstProof = false;
  let monthFirstProof = false;

  for (const cell of cells) {
    const { first, second } = SLASH_PATTERN.exec(cell.trim())?.groups ?? {};
    if (first === undefined || second === undefined) {
      continue;
    }
    dayFirstProof ||= Number(first) > MAX_MONTH;
    monthFirstProof ||= Number(second) > MAX_MONTH;
  }

  return dayFirstProof && !monthFirstProof ? "day-first" : "month-first";
}

/**
 * Reads one Outlook date cell and returns `YYYY-MM-DD`, or `null` when the cell has no date.
 *
 * The reader does not trust one format. It accepts ISO (`1990-04-23`), a slash date in the order
 * the caller gives (see `inferSlashDateOrder`) and `D.M.YYYY` (a dot always means day first, as in
 * a Czech Excel export). Anything else, an impossible day, and the "no date" values Outlook writes
 * (`0/0/00`, a year before 1900, the year 4501) give `null`.
 */
function parseOutlookDate(raw: string, slashOrder: SlashDateOrder): string | null {
  const parts = matchParts(raw.trim(), slashOrder);
  if (parts === null) {
    return null;
  }

  const year = Number(parts.year);
  if (year < MIN_YEAR || year > MAX_YEAR) {
    return null;
  }
  if (!isRealCalendarDate(year, Number(parts.month), Number(parts.day))) {
    return null;
  }
  return toIsoDate(parts.year, parts.month, parts.day);
}

export type { SlashDateOrder };
export { inferSlashDateOrder, parseOutlookDate };
