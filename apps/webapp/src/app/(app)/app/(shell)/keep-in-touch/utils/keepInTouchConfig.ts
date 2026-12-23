/**
 * Canonical list of keep-in-touch frequency presets.
 * The `value` is the number of days between desired follow-ups.
 * `null` means "don't keep in touch" (removes the contact from the page).
 */
export const KEEP_IN_TOUCH_PRESETS = [
  { days: 7, labelKey: "FrequencyWeekly", value: "7" },
  { days: 14, labelKey: "FrequencyBiweekly", value: "14" },
  { days: 90, labelKey: "FrequencyQuarterly", value: "90" },
  { days: 180, labelKey: "FrequencyBiannually", value: "180" },
  { days: 365, labelKey: "FrequencyYearly", value: "365" },
] as const;

export type KeepInTouchDays = (typeof KEEP_IN_TOUCH_PRESETS)[number]["days"];

/**
 * Returns the label key for a given number of days, or undefined if no preset matches.
 */
export function getPresetLabelKey(days: number): string | undefined {
  return KEEP_IN_TOUCH_PRESETS.find((p) => p.days === days)?.labelKey;
}

/**
 * Computes the next due date from lastInteraction + frequencyDays.
 * Returns null if either value is missing.
 */
export function computeNextDueDate(
  lastInteraction: string | null | undefined,
  keepFrequencyDays: number | null | undefined,
): Date | null {
  if (!lastInteraction || !keepFrequencyDays) {
    return null;
  }
  const next = new Date(lastInteraction);
  next.setDate(next.getDate() + keepFrequencyDays);
  return next;
}

/**
 * A person with a cadence and no last interaction is due today.
 * No due date has passed, so the row is not overdue.
 */
export function keepInTouchDueWithoutInteraction(
  lastInteraction: string | null | undefined,
  keepFrequencyDays: number | null | undefined,
): boolean {
  return Boolean(keepFrequencyDays) && !lastInteraction;
}

/**
 * Days until the next keep-in-touch due date.
 * A person with a cadence and no last interaction sorts first.
 */
export function computeDaysUntilDue(
  lastInteraction: string | null | undefined,
  keepFrequencyDays: number | null | undefined,
): number {
  if (!keepFrequencyDays) {
    return 0;
  }

  if (!lastInteraction) {
    return Number.NEGATIVE_INFINITY;
  }

  const nextDue = new Date(lastInteraction);
  nextDue.setDate(nextDue.getDate() + keepFrequencyDays);

  const now = new Date();
  const diffMs = nextDue.getTime() - now.getTime();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}
