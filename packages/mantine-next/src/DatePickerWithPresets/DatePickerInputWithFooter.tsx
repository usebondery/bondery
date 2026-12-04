"use client";

import { toLocalCalendarDateString } from "@bondery/helpers/date";
import { Stack } from "@mantine/core";
import {
  DatePicker,
  type DatePickerInputProps,
  getDefaultClampedDate,
  getFormattedDate,
  PickerInputBase,
  pickCalendarProps,
  useDatesContext,
} from "@mantine/dates";
import { useDisclosure, useUncontrolled } from "@mantine/hooks";
import type { ReactElement, ReactNode } from "react";

type DatePickerInputWithFooterProps = DatePickerInputProps<"default"> & {
  dropdownFooter?: ReactNode;
  isPresetDisabled?: (value: string) => boolean;
};

function toValueString(value: Date | string | null | undefined): string | null {
  return toLocalCalendarDateString(value);
}

function useDatePickerInputState({
  closeOnChange,
  defaultValue,
  locale,
  onChange,
  value,
  valueFormat,
  valueFormatter,
}: Pick<
  DatePickerInputWithFooterProps,
  | "closeOnChange"
  | "defaultValue"
  | "locale"
  | "onChange"
  | "value"
  | "valueFormat"
  | "valueFormatter"
>) {
  const dates = useDatesContext();
  const [dropdownOpened, dropdownHandlers] = useDisclosure(false);
  const [_value, setUncontrolledValue] = useUncontrolled<string | null>({
    defaultValue: toValueString(defaultValue ?? null),
    finalValue: null,
    onChange,
    value: value === undefined ? undefined : toValueString(value),
  });
  const formattedValue = getFormattedDate({
    date: _value,
    format: valueFormat ?? "MMMM D, YYYY",
    formatter: valueFormatter,
    labelSeparator: dates.getLabelSeparator(),
    locale: dates.getLocale(locale),
    type: "default",
  });

  const setValue = (next: string | null) => {
    if (closeOnChange) {
      dropdownHandlers.close();
    }
    setUncontrolledValue(next);
  };

  return { dropdownHandlers, dropdownOpened, formattedValue, setValue, value: _value };
}

/**
 * Mantine `DatePickerInput` plus an optional node under the calendar.
 * `DatePickerInput` has no footer slot. This wrapper uses the same `PickerInputBase`
 * path so the checkbox can sit in the dropdown.
 */
export function DatePickerInputWithFooter({
  attributes,
  classNames,
  closeOnChange = true,
  defaultDate,
  defaultValue,
  dropdownFooter,
  dropdownType = "popover",
  isPresetDisabled,
  locale,
  maxDate,
  minDate,
  onChange,
  presets,
  size = "sm",
  styles,
  unstyled,
  value,
  valueFormat = "MMMM D, YYYY",
  valueFormatter,
  variant,
  ...rest
}: DatePickerInputWithFooterProps): ReactElement {
  const { calendarProps, others } = pickCalendarProps(rest);
  const { vars: _vars, ...inputOthers } = others;
  const input = useDatePickerInputState({
    closeOnChange,
    defaultValue,
    locale,
    onChange,
    value,
    valueFormat,
    valueFormatter,
  });
  const pickerDefaultDate = input.value || toValueString(defaultDate);
  // DatePickerInput classNames mix input and calendar names. DatePicker and
  // PickerInputBase each accept a subset.
  const pickerClassNames = classNames as never;
  const pickerStyles = styles as never;
  const picker = (
    <DatePicker
      {...calendarProps}
      __onPresetSelect={(preset) => {
        if (Array.isArray(preset)) {
          return;
        }
        const next = toValueString(preset);
        if (next && isPresetDisabled?.(next)) {
          return;
        }
        input.setValue(next);
      }}
      __staticSelector="DatePickerInput"
      __stopPropagation={dropdownType === "popover"}
      attributes={attributes}
      classNames={pickerClassNames}
      defaultDate={pickerDefaultDate || getDefaultClampedDate({ maxDate, minDate })}
      locale={locale}
      maxDate={maxDate}
      minDate={minDate}
      onChange={input.setValue}
      presets={presets}
      size={size}
      styles={pickerStyles}
      type="default"
      unstyled={unstyled}
      value={input.value}
      variant={variant}
    />
  );

  return (
    <PickerInputBase
      {...inputOthers}
      __staticSelector="DatePickerInput"
      attributes={attributes}
      classNames={pickerClassNames}
      dropdownHandlers={input.dropdownHandlers}
      dropdownOpened={input.dropdownOpened}
      dropdownType={dropdownType}
      formattedValue={input.formattedValue}
      onClear={() => input.setValue(null)}
      shouldClear={input.value !== null}
      size={size}
      styles={pickerStyles}
      type="default"
      unstyled={unstyled}
      value={input.value}
      variant={variant}
      withPresets={Boolean(presets)}
    >
      {dropdownFooter ? (
        <Stack gap="xs">
          {picker}
          {dropdownFooter}
        </Stack>
      ) : (
        picker
      )}
    </PickerInputBase>
  );
}

export type { DatePickerInputWithFooterProps };
