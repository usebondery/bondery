import { formatLocalCalendarDate, toLocalCalendarDateString } from "@bondery/helpers/date";
import type { DatePickerInputProps } from "@mantine/dates";

const DAYS_PER_WEEK = 7;

type PresetKind = "lastMonth" | "lastWeek" | "lastYear" | "today" | "tomorrow" | "yesterday";

interface DatePickerPresetLabels {
  lastMonth: string;
  lastWeek: string;
  lastYear: string;
  today: string;
  tomorrow: string;
  yesterday: string;
}

interface PresetItem {
  disabled: boolean;
  offsetDays: number;
  textLabel: string;
  value: string;
}

function startOfLocalDay(value: Date) {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate());
}

function dayOffsetFromToday(today: Date, value: Date) {
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.round((startOfLocalDay(value).getTime() - today.getTime()) / msPerDay);
}

function collectPresetItems({
  maxDate,
  minDate,
  omitYearChecked,
  presetLabels,
  today,
}: {
  maxDate: DatePickerInputProps<"default">["maxDate"];
  minDate: DatePickerInputProps<"default">["minDate"];
  omitYearChecked: boolean;
  presetLabels: DatePickerPresetLabels;
  today: Date;
}): PresetItem[] {
  const lastYear = new Date(today.getFullYear() - 1, today.getMonth(), today.getDate());
  const lastMonth = new Date(today.getFullYear(), today.getMonth() - 1, today.getDate());
  const lastWeek = new Date(today.getFullYear(), today.getMonth(), today.getDate() - DAYS_PER_WEEK);
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  const minDay = toLocalCalendarDateString(minDate);
  const maxDay = toLocalCalendarDateString(maxDate);
  const items: Array<{ date: Date; kind: PresetKind; textLabel: string }> = [
    { date: lastYear, kind: "lastYear", textLabel: presetLabels.lastYear },
    { date: lastMonth, kind: "lastMonth", textLabel: presetLabels.lastMonth },
    { date: lastWeek, kind: "lastWeek", textLabel: presetLabels.lastWeek },
    { date: yesterday, kind: "yesterday", textLabel: presetLabels.yesterday },
    { date: today, kind: "today", textLabel: presetLabels.today },
    { date: tomorrow, kind: "tomorrow", textLabel: presetLabels.tomorrow },
  ];
  const mapped: PresetItem[] = [];
  for (const { date, kind, textLabel } of items) {
    const value = formatLocalCalendarDate(date);
    if (minDay && value < minDay) {
      continue;
    }
    if (maxDay && value > maxDay) {
      continue;
    }
    mapped.push({
      disabled: omitYearChecked && kind === "lastYear",
      offsetDays: dayOffsetFromToday(today, date),
      textLabel,
      value,
    });
  }
  return mapped;
}

export type { DatePickerPresetLabels, PresetItem };
export { collectPresetItems };
