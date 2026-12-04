// biome-ignore-all lint/nursery/useReactCompiler: intentional ref sync and controlled local state for React Compiler
"use client";

import { toLocalCalendarDate, toLocalCalendarDateString } from "@bondery/helpers/date";
import { Checkbox, Group, Text } from "@mantine/core";
import type { DatePickerInputProps } from "@mantine/dates";
import { IconCalendar } from "@tabler/icons-react";
import { type ReactElement, useEffect, useRef } from "react";
import { DatePickerInputWithFooter } from "#DatePickerWithPresets/DatePickerInputWithFooter.js";
import {
  collectPresetItems,
  type DatePickerPresetLabels,
  type PresetItem,
} from "#DatePickerWithPresets/date-picker-presets.js";
import { toPickerDisplayValue } from "#DatePickerWithPresets/date-picker-value.js";

function startOfLocalDay(value: Date) {
  return (
    toLocalCalendarDate(value) ?? new Date(value.getFullYear(), value.getMonth(), value.getDate())
  );
}

function formatDayOffset(offsetDays: number) {
  if (offsetDays === 0) {
    return "0";
  }
  return offsetDays > 0 ? `+${offsetDays}` : `${offsetDays}`;
}

function markActivePresetButtons(presets: PresetItem[], current: string | null) {
  setTimeout(() => {
    for (const button of document.querySelectorAll<HTMLButtonElement>(".presetsButton")) {
      const labelText = button.textContent?.trim() ?? "";
      const isActive = presets.some(
        (preset) => labelText.includes(preset.textLabel) && preset.value === current,
      );
      if (isActive) {
        button.setAttribute("data-active", "true");
      } else {
        button.removeAttribute("data-active");
      }
    }
  }, 0);
}

function OmitYearCheckbox({ omitYear }: { omitYear: DatePickerOmitYear }) {
  return (
    <Checkbox
      checked={omitYear.checked}
      className="omitYearCheckbox"
      description={omitYear.hint}
      label={omitYear.label}
      onChange={(event) => omitYear.onChange(event.currentTarget.checked)}
      size="sm"
    />
  );
}

function usePresetValueRef(
  value: DatePickerInputProps<"default">["value"],
  defaultValue: DatePickerInputProps<"default">["defaultValue"],
) {
  const valueRef = useRef<string | null>(
    toLocalCalendarDateString(
      (value as Date | string | null) ?? (defaultValue as Date | string | null) ?? null,
    ),
  );

  useEffect(() => {
    if (value !== undefined) {
      valueRef.current = toLocalCalendarDateString(value as Date | string | null);
    }
  }, [value]);

  return valueRef;
}

function DatePresetLabel({
  disabled,
  offsetDays,
  label,
}: {
  disabled: boolean;
  label: string;
  offsetDays: number;
}) {
  return (
    <Group
      aria-disabled={disabled || undefined}
      data-preset-disabled={disabled || undefined}
      gap="xs"
      justify="flex-start"
      wrap="nowrap"
    >
      <Text
        component="span"
        opacity={0.7}
        size="sm"
        style={{ fontVariantNumeric: "tabular-nums" }}
        ta="right"
        w="4ch"
      >
        {formatDayOffset(offsetDays)}
      </Text>
      <Text component="span" size="sm">
        {label}
      </Text>
    </Group>
  );
}

/**
 * Date picker with quick presets.
 * Presets are chronological (past → future). Each button shows a day offset
 * from today (`-1`, `0`, `+1`, …) so the list is scannable.
 * The currently selected preset is highlighted with a primary-colour background
 * (via the `presetsButton[data-active]` CSS rule).
 * Labels come from the caller so this package does not own translations.
 */
export function DatePickerWithPresets({
  classNames,
  omitYear,
  onChange,
  onDropdownOpen,
  popoverProps,
  presetLabels,
  ...props
}: DatePickerWithPresetsProps): ReactElement {
  const today = startOfLocalDay(new Date());
  const omitYearChecked = omitYear?.checked === true;
  const presetItems = collectPresetItems({
    maxDate: props.maxDate,
    minDate: props.minDate,
    omitYearChecked,
    presetLabels,
    today,
  });

  const presets =
    presetItems.length > 0
      ? presetItems.map((item) => ({
          label: (
            <DatePresetLabel
              disabled={item.disabled}
              label={item.textLabel}
              offsetDays={item.offsetDays}
            />
          ),
          value: item.value,
        }))
      : undefined;
  const disabledPresetValues = new Set(
    presetItems.filter((item) => item.disabled).map((item) => item.value),
  );

  // Stable ref so `markActivePresetButtons` can look up a preset by label text
  // instead of by DOM index when more than one picker is open.
  const presetsRef = useRef(presetItems);
  presetsRef.current = presetItems;
  const valueRef = usePresetValueRef(props.value, props.defaultValue);

  const displayValue = toPickerDisplayValue(
    (props.value as Date | string | null | undefined) ?? undefined,
    omitYearChecked,
    today,
  );

  return (
    <DatePickerInputWithFooter
      classNames={{
        presetButton: "presetsButton",
        presetsList: "presetsList",
        ...(classNames as Record<string, string> | undefined),
      }}
      leftSection={<IconCalendar size={16} />}
      valueFormat="YYYY-MM-DD"
      {...props}
      dropdownFooter={omitYear ? <OmitYearCheckbox omitYear={omitYear} /> : undefined}
      isPresetDisabled={(value) => disabledPresetValues.has(value)}
      maxLevel={omitYearChecked ? "month" : props.maxLevel}
      monthLabelFormat={omitYearChecked ? "MMMM" : props.monthLabelFormat}
      onChange={(val) => {
        const next = toLocalCalendarDateString(val as Date | string | null);
        valueRef.current = next;
        markActivePresetButtons(presetsRef.current, next);
        onChange?.(val);
      }}
      popoverProps={{
        width: "max-content",
        ...popoverProps,
        onOpen: () => {
          markActivePresetButtons(presetsRef.current, valueRef.current);
          onDropdownOpen?.();
          popoverProps?.onOpen?.();
        },
      }}
      presets={presets}
      value={displayValue as DatePickerInputProps<"default">["value"]}
    />
  );
}

export interface DatePickerOmitYear {
  checked: boolean;
  hint?: string;
  label: string;
  onChange: (checked: boolean) => void;
}

export type DatePickerWithPresetsProps = Omit<DatePickerInputProps<"default">, "onDropdownOpen"> & {
  omitYear?: DatePickerOmitYear;
  onDropdownOpen?: () => void;
  presetLabels: DatePickerPresetLabels;
};
