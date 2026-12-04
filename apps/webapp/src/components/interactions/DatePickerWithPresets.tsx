"use client";

import { formatUserDate, toLocalCalendarDate } from "@bondery/helpers/date";
import {
  type DatePickerOmitYear,
  DatePickerWithPresets as DatePickerWithPresetsBase,
  type DatePickerWithPresetsProps as DatePickerWithPresetsBaseProps,
} from "@bondery/mantine-next";
import { useCommonTranslations, useInteractionsPageTranslations } from "@/lib/i18n/generated/hooks";
import { useDateFormatter } from "@/lib/i18n/useDateFormatter";

type DatePickerWithPresetsProps = Omit<
  DatePickerWithPresetsBaseProps,
  "omitYear" | "presetLabels"
> & {
  omitYear?: Omit<DatePickerOmitYear, "hint" | "label">;
};

/**
 * Webapp date picker. Supplies preset labels and locale-aware value text.
 */
export function DatePickerWithPresets({
  omitYear,
  valueFormatter,
  ...props
}: DatePickerWithPresetsProps) {
  const t = useInteractionsPageTranslations();
  const tCommon = useCommonTranslations();
  const formatter = useDateFormatter();
  const omitYearChecked = omitYear?.checked === true;

  const formatValue =
    valueFormatter ??
    (({ date }) => {
      if (typeof date !== "string" && !(date instanceof Date)) {
        return "";
      }
      const parsed = toLocalCalendarDate(date);
      if (!parsed) {
        return "";
      }
      return formatUserDate(
        parsed,
        { ...formatter.ctx, timeZone: undefined },
        omitYearChecked ? "monthDay" : "long",
      );
    });

  return (
    <DatePickerWithPresetsBase
      {...props}
      omitYear={
        omitYear
          ? {
              checked: omitYear.checked,
              hint: tCommon("dates.withoutYearHint"),
              label: tCommon("dates.withoutYear"),
              onChange: omitYear.onChange,
            }
          : undefined
      }
      presetLabels={{
        lastMonth: t("DatePresetLastMonth"),
        lastWeek: t("DatePresetLastWeek"),
        lastYear: t("DatePresetLastYear"),
        today: t("DatePresetToday"),
        tomorrow: t("DatePresetTomorrow"),
        yesterday: t("DatePresetYesterday"),
      }}
      valueFormatter={formatValue}
    />
  );
}
