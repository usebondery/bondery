"use client";

import { toLocalCalendarDateString } from "@bondery/helpers/date";
import { Box } from "@mantine/core";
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

type DatePickerInputWithLeadingColumnProps = DatePickerInputProps<"default"> & {
  /**
   * A column to the inline-start of the calendar, before the presets.
   *
   * A vertical line separates it from the presets, the same way the presets column is separated
   * from the calendar. Use it for a control that changes the calendar such as Without year.
   */
  leadingColumn?: ReactNode;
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
  DatePickerInputWithLeadingColumnProps,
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
 * The dropdown body: the optional leading column, then the picker.
 *
 * The leading column takes the inline-start edge, so the line between it and the presets matches
 * the line Mantine draws between the presets and the calendar.
 */
function DropdownContent({
  leadingColumn,
  picker,
}: {
  leadingColumn: ReactNode;
  picker: ReactNode;
}): ReactElement {
  if (!leadingColumn) {
    return <>{picker}</>;
  }

  return (
    <Box className="datePickerRow">
      <Box className="datePickerLeadingColumn">{leadingColumn}</Box>
      {picker}
    </Box>
  );
}

/**
 * Mantine `DatePickerInput` plus optional columns beside the calendar.
 *
 * `DatePickerInput` has no slot for a control next to the calendar. This wrapper uses the same
 * `PickerInputBase` path, so `leadingColumn` can sit before the presets in the same row.
 */
export function DatePickerInputWithLeadingColumn({
  attributes,
  classNames,
  closeOnChange = true,
  defaultDate,
  defaultValue,
  dropdownType = "popover",
  isPresetDisabled,
  leadingColumn,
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
}: DatePickerInputWithLeadingColumnProps): ReactElement {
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

  // The line between the leading column and the presets mirrors the one Mantine draws between
  // the presets and the calendar.
  const dropdownContent = <DropdownContent leadingColumn={leadingColumn} picker={picker} />;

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
      {dropdownContent}
    </PickerInputBase>
  );
}

export type { DatePickerInputWithLeadingColumnProps };
