const DAYS_PER_WEEK = 7;
const DAYS_PER_MONTH = 365.25 / 12;
const MONTHS_PER_YEAR = 12;
/** From here on, weeks say more than a count of days. */
const FIRST_DAY_IN_WEEKS = 14;
/** From here on, months say more than a count of weeks. */
const FIRST_DAY_IN_MONTHS = 60;

function relativeText(days: number, localeTag: string): string {
  if (days < FIRST_DAY_IN_WEEKS) {
    // "auto" gives "today" and "tomorrow". Weeks and months stay a count, not "next month".
    return new Intl.RelativeTimeFormat(localeTag, { numeric: "auto" }).format(days, "day");
  }
  const counted = new Intl.RelativeTimeFormat(localeTag);
  if (days < FIRST_DAY_IN_MONTHS) {
    return counted.format(Math.round(days / DAYS_PER_WEEK), "week");
  }
  return counted.format(Math.min(Math.round(days / DAYS_PER_MONTH), MONTHS_PER_YEAR), "month");
}

/** Time until a day that is at most a year away, as a label that starts with a capital. */
export function formatDaysLeft(days: number, localeTag: string): string {
  const text = relativeText(days, localeTag);
  return text.charAt(0).toLocaleUpperCase(localeTag) + text.slice(1);
}
