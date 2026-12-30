import type { DateFormatPreference, TimeFormatPreference } from "@bondery/schemas";
import { buildIntlLocaleTag, formatOrderedDate } from "@bondery/schemas/locale";

type DateTimeFormatContext = {
  /** UI locale code (`cs`, `de`). Helpers build the Intl tag internally. */
  locale: string;
  dateFormat: DateFormatPreference;
  timeFormat: TimeFormatPreference;
  /** IANA timezone. Omit for the runtime local zone. */
  timeZone?: string;
};

type UserDateStyle =
  "numeric" | "short" | "medium" | "long" | "monthDay" | "monthYear" | "monthYearLong";

/** One calendar field, for a split date rail. Use `formatUserDate` for a full date. */
type UserDateField = "monthShort" | "monthLong" | "yearNumeric" | "dayTwoDigit" | "weekdayLong";

type NumericDateOrder = "mdy" | "dmy" | "ymd";

const CLOCK_PATTERN = /^(?<group1>\d{1,2}):(?<group2>[0-5]\d)(?::(?<group3>[0-5]\d))?$/u;
const LAST_HOUR_OF_DAY = 23;

/** Fixed sample dates. Only the clock or the field order is read from them, never the day itself. */
const SAMPLE_YEAR = 2026;
const MORNING_SAMPLE_HOUR = 5;
const AFTERNOON_SAMPLE_HOUR = 17;
/** A day above 12 cannot be a month, so its place in a formatted date shows the field order. */
const UNAMBIGUOUS_SAMPLE_DAY = 13;

/**
 * Shared `Intl.DateTimeFormat` instances. Building one costs far more than formatting with it,
 * and a timezone picker formats hundreds of clocks every second, so each locale and option set
 * is built once. Formatters are stateless, so sharing them is safe. The cap keeps a runaway
 * key space from growing without bound.
 */
const DATE_TIME_FORMAT_CACHE_LIMIT = 2000;
const dateTimeFormats = new Map<string, Intl.DateTimeFormat>();

function cachedDateTimeFormat(
  locale: string,
  options: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let format = dateTimeFormats.get(key);
  if (!format) {
    if (dateTimeFormats.size >= DATE_TIME_FORMAT_CACHE_LIMIT) {
      dateTimeFormats.clear();
    }
    format = new Intl.DateTimeFormat(locale, options);
    dateTimeFormats.set(key, format);
  }
  return format;
}

function intlTag(ctx: DateTimeFormatContext): string {
  return buildIntlLocaleTag(ctx.locale, ctx.timeFormat);
}

function zoneOptions(ctx: DateTimeFormatContext): Pick<Intl.DateTimeFormatOptions, "timeZone"> {
  return ctx.timeZone ? { timeZone: ctx.timeZone } : {};
}

function partValue(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes): string {
  return parts.find((part) => part.type === type)?.value ?? "";
}

function joinNamedDate(order: NumericDateOrder, month: string, day: string, year?: string): string {
  if (!year) {
    return order === "mdy" ? `${month} ${day}` : `${day} ${month}`;
  }

  if (order === "mdy") {
    return `${month} ${day}, ${year}`;
  }
  if (order === "dmy") {
    return `${day} ${month} ${year}`;
  }
  return `${year} ${month} ${day}`;
}

function joinMonthYear(order: NumericDateOrder, month: string, year: string): string {
  return order === "ymd" ? `${year} ${month}` : `${month} ${year}`;
}

function namedFieldOptions(style: Exclude<UserDateStyle, "numeric">): Intl.DateTimeFormatOptions {
  switch (style) {
    case "short":
      return { day: "numeric", month: "short", year: "numeric" };
    case "medium":
      return { day: "numeric", month: "short", year: "numeric" };
    case "long":
      return { day: "numeric", month: "long", year: "numeric" };
    case "monthDay":
      return { day: "numeric", month: "long" };
    case "monthYear":
      return { month: "short", year: "numeric" };
    case "monthYearLong":
      return { month: "long", year: "numeric" };
  }
}

function formatNamedOverride(
  date: Date,
  ctx: DateTimeFormatContext,
  style: Exclude<UserDateStyle, "numeric">,
  order: NumericDateOrder,
): string {
  const parts = cachedDateTimeFormat(intlTag(ctx), {
    ...namedFieldOptions(style),
    ...zoneOptions(ctx),
  }).formatToParts(date);
  const month = partValue(parts, "month");
  const day = partValue(parts, "day");
  const year = partValue(parts, "year");

  if (style === "monthYear" || style === "monthYearLong") {
    return joinMonthYear(order, month, year);
  }
  if (style === "monthDay") {
    return joinNamedDate(order, month, day);
  }
  return joinNamedDate(order, month, day, year);
}

/**
 * Formats a calendar date. `numeric` uses `formatOrderedDate`.
 * Named styles still honor `mdy` / `dmy` / `ymd` via `formatToParts`.
 *
 * `options.timeZone` overrides `ctx.timeZone` for one call. Use it for a
 * calendar date held as UTC midnight, which must not shift to the day before.
 */
function formatUserDate(
  date: Date,
  ctx: DateTimeFormatContext,
  style: UserDateStyle = "numeric",
  options?: { timeZone?: string },
): string {
  const resolved: DateTimeFormatContext = options?.timeZone
    ? { ...ctx, timeZone: options.timeZone }
    : ctx;

  if (style === "numeric") {
    return formatOrderedDate({
      date,
      dateFormat: resolved.dateFormat,
      intlLocaleTag: intlTag(resolved),
      timeZone: resolved.timeZone,
    });
  }

  if (resolved.dateFormat === "locale") {
    if (style === "short" || style === "medium" || style === "long") {
      return cachedDateTimeFormat(intlTag(resolved), {
        dateStyle: style,
        ...zoneOptions(resolved),
      }).format(date);
    }

    return cachedDateTimeFormat(intlTag(resolved), {
      ...namedFieldOptions(style),
      ...zoneOptions(resolved),
    }).format(date);
  }

  return formatNamedOverride(date, resolved, style, resolved.dateFormat);
}

const DATE_FIELD_OPTIONS: Record<UserDateField, Intl.DateTimeFormatOptions> = {
  dayTwoDigit: { day: "2-digit" },
  monthLong: { month: "long" },
  monthShort: { month: "short" },
  weekdayLong: { weekday: "long" },
  yearNumeric: { year: "numeric" },
};

function formatTimeOfDate(
  date: Date,
  ctx: DateTimeFormatContext,
  options?: { withSeconds?: boolean },
): string {
  const timeOptions: Intl.DateTimeFormatOptions = {
    // A 24h clock pads the hour. A 12h clock does not, in most locales.
    hour: ctx.timeFormat === "24h" ? "2-digit" : "numeric",
    minute: "2-digit",
    ...(options?.withSeconds ? { second: "2-digit" } : {}),
    ...zoneOptions(ctx),
  };

  return cachedDateTimeFormat(intlTag(ctx), timeOptions).format(date);
}

/**
 * Formats the wall clock of a `Date` instant in `ctx.timeZone`.
 * The shape (12h or 24h, day-period labels and their position) comes from
 * `Intl` in `ctx.locale`, so the label stays correct in every locale.
 */
function formatUserTime(
  date: Date,
  ctx: DateTimeFormatContext,
  options?: { withSeconds?: boolean },
): string {
  return formatTimeOfDate(date, ctx, options);
}

function parseClockTime(hhmmss: string): { hour: number; minute: number; second: number } | null {
  const match = CLOCK_PATTERN.exec(hhmmss.trim());
  if (!match) {
    return null;
  }

  const hour = Number.parseInt(match[1] ?? "", 10);
  const minute = Number.parseInt(match[2] ?? "", 10);
  const second = Number.parseInt(match[3] ?? "0", 10);
  if (hour > LAST_HOUR_OF_DAY) {
    return null;
  }

  return { hour, minute, second };
}

type LocaleDayjsToken = "D MMMM" | "D MMMM YYYY" | "MMMM D" | "MMMM D, YYYY" | "YYYY MMMM D";

function localeDayjsToken(ctx: DateTimeFormatContext, withYear: boolean): LocaleDayjsToken {
  const sample = new Date(SAMPLE_YEAR, 10, UNAMBIGUOUS_SAMPLE_DAY);
  const parts = cachedDateTimeFormat(intlTag(ctx), {
    day: "numeric",
    month: "long",
    ...(withYear ? { year: "numeric" as const } : {}),
  }).formatToParts(sample);
  const order = parts
    .filter((part) => part.type === "year" || part.type === "month" || part.type === "day")
    .map((part) => part.type);

  if (!withYear) {
    return order[0] === "month" ? "MMMM D" : "D MMMM";
  }
  if (order[0] === "year") {
    return "YYYY MMMM D";
  }
  if (order[0] === "month") {
    return "MMMM D, YYYY";
  }
  return "D MMMM YYYY";
}

/**
 * Formats a stored `HH:mm[:ss]` clock that belongs to no date.
 * The value is local wall-clock time, so a fixed UTC date carries the digits.
 * `ctx.timeZone` does not apply. Use `formatUserTime` for a `Date` instant.
 */
export function formatClockTime(
  hhmmss: string,
  ctx: DateTimeFormatContext,
  options?: { withSeconds?: boolean },
): string {
  const parsed = parseClockTime(hhmmss);
  if (!parsed) {
    return hhmmss;
  }

  const date = new Date(Date.UTC(SAMPLE_YEAR, 0, 1, parsed.hour, parsed.minute, parsed.second));
  return formatTimeOfDate(date, { ...ctx, timeZone: "UTC" }, options);
}

/** Date and wall clock in `ctx.timeZone`, for a tooltip or a detail row. */
export function formatUserDateTime(date: Date, ctx: DateTimeFormatContext): string {
  return `${formatUserDate(date, ctx, "medium")} ${formatUserTime(date, ctx)}`;
}

/**
 * Day-period labels from `Intl` in `ctx.locale`.
 * A clock display takes its label from `formatUserTime`. This exists for an
 * input control, such as Mantine `TimePicker`, that renders its own labels.
 */
export function amPmLabelsForLocale(ctx: DateTimeFormatContext): { am: string; pm: string } {
  const tag = buildIntlLocaleTag(ctx.locale, "12h");
  const timeOptions: Intl.DateTimeFormatOptions = {
    hour: "numeric",
    hour12: true,
    timeZone: "UTC",
  };
  const morning = new Date(Date.UTC(SAMPLE_YEAR, 0, 1, MORNING_SAMPLE_HOUR, 0, 0));
  const afternoon = new Date(Date.UTC(SAMPLE_YEAR, 0, 1, AFTERNOON_SAMPLE_HOUR, 0, 0));
  const am =
    partValue(cachedDateTimeFormat(tag, timeOptions).formatToParts(morning), "dayPeriod") || "AM";
  const pm =
    partValue(cachedDateTimeFormat(tag, timeOptions).formatToParts(afternoon), "dayPeriod") || "PM";
  return { am, pm };
}

/**
 * Mantine `DateInput` / `DatePickerInput` `valueFormat` token string.
 * Prefer `valueFormatter` + `formatUserDate` for locale display. These tokens are a
 * fallback. Do not return dayjs `LL` — that plugin is not loaded.
 */
export function dateInputValueFormat(
  ctx: DateTimeFormatContext,
  options?: { withYear?: boolean },
):
  | "D MMMM"
  | "D MMMM YYYY"
  | "DD/MM"
  | "DD/MM/YYYY"
  | "MM-DD"
  | "MM/DD"
  | "MM/DD/YYYY"
  | "MMMM D"
  | "MMMM D, YYYY"
  | "YYYY MMMM D"
  | "YYYY-MM-DD" {
  const withYear = options?.withYear ?? true;

  if (ctx.dateFormat === "mdy") {
    return withYear ? "MM/DD/YYYY" : "MM/DD";
  }
  if (ctx.dateFormat === "dmy") {
    return withYear ? "DD/MM/YYYY" : "DD/MM";
  }
  if (ctx.dateFormat === "ymd") {
    return withYear ? "YYYY-MM-DD" : "MM-DD";
  }

  return localeDayjsToken(ctx, withYear);
}

export type { DateTimeFormatContext, UserDateField, UserDateStyle };
export { formatUserDate, formatUserTime };

/**
 * Formats one calendar field. Use it for a split date rail or a group heading.
 * Use `formatUserDate` when the user needs a full date.
 */
export function formatUserDateField(
  date: Date,
  ctx: DateTimeFormatContext,
  field: UserDateField,
  options?: { timeZone?: string },
): string {
  const resolved: DateTimeFormatContext = options?.timeZone
    ? { ...ctx, timeZone: options.timeZone }
    : ctx;

  return cachedDateTimeFormat(intlTag(resolved), {
    ...DATE_FIELD_OPTIONS[field],
    ...zoneOptions(resolved),
  }).format(date);
}

export type { DateFormatPreference, TimeFormatPreference } from "@bondery/schemas";
export { formatOrderedDate } from "@bondery/schemas/locale";
export { cachedDateTimeFormat };
