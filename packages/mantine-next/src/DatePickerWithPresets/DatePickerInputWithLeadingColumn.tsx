"use client";

import { toLocalCalendarDateString } from "@bondery/helpers/date";
import { Box, UnstyledButton } from "@mantine/core";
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
import { type ReactElement, type ReactNode, useRef, useState } from "react";

type DatePickerInputWithLeadingColumnProps = DatePickerInputProps<"default"> & {
  /**
   * Sits above the presets in the same column.
   *
   * The dropdown stays two columns: this control plus the presets on the inline-start, the
   * calendar on the inline-end. A vertical line still splits those columns. Use it for Without year.
   */
  leadingColumn?: ReactNode;
  isPresetDisabled?: (value: string) => boolean;
};

type PresetEntry = {
  label: ReactNode;
  value: Date | string;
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

function toPresetEntries(presets: DatePickerInputProps<"default">["presets"]): PresetEntry[] {
  return (presets ?? []).flatMap((preset): PresetEntry[] => {
    const { value } = preset;
    if (value === null || value === undefined || Array.isArray(value)) {
      return [];
    }
    return [{ label: preset.label, value }];
  });
}

function applyPreset(
  preset: Date | string,
  isPresetDisabled: ((value: string) => boolean) | undefined,
  setValue: (next: string | null) => void,
) {
  const next = toValueString(preset);
  if (next && isPresetDisabled?.(next)) {
    return;
  }
  setValue(next);
}

/**
 * Without year plus the preset list, in one column with the same divider Mantine draws.
 */
function PresetColumn({
  header,
  onSelect,
  presets,
  stopPropagation,
}: {
  header: ReactNode;
  onSelect: (value: string) => void;
  presets: PresetEntry[];
  stopPropagation: boolean;
}): ReactElement {
  const [tabIndex, setTabIndex] = useState(0);
  const buttonsRef = useRef<Array<HTMLButtonElement | null>>([]);

  return (
    <Box className="datePickerPresetColumn">
      {header ? <Box className="omitYearHeader">{header}</Box> : null}
      {presets.map((preset, index) => {
        const value = toValueString(preset.value);
        if (!value) {
          return null;
        }
        return (
          <UnstyledButton
            className="presetsButton"
            data-mantine-stop-propagation={stopPropagation || undefined}
            data-preset
            key={value}
            onClick={() => onSelect(value)}
            onFocus={() => setTabIndex(index)}
            onKeyDown={(event) => {
              if (event.key !== "ArrowDown" && event.key !== "ArrowUp") {
                return;
              }
              event.preventDefault();
              const nextIndex = event.key === "ArrowDown" ? index + 1 : index - 1;
              buttonsRef.current[nextIndex]?.focus();
            }}
            onMouseDown={(event) => event.preventDefault()}
            ref={(node) => {
              buttonsRef.current[index] = node;
            }}
            tabIndex={index === Math.min(tabIndex, presets.length - 1) ? 0 : -1}
          >
            {preset.label}
          </UnstyledButton>
        );
      })}
    </Box>
  );
}

function DropdownBody({
  header,
  onSelect,
  picker,
  presets,
  stopPropagation,
}: {
  header: ReactNode;
  onSelect: (value: string) => void;
  picker: ReactNode;
  presets: DatePickerInputProps<"default">["presets"];
  stopPropagation: boolean;
}): ReactElement {
  if (!header) {
    return <>{picker}</>;
  }

  return (
    <Box className="datePickerRow">
      <PresetColumn
        header={header}
        onSelect={onSelect}
        presets={toPresetEntries(presets)}
        stopPropagation={stopPropagation}
      />
      {picker}
    </Box>
  );
}

/**
 * Mantine `DatePickerInput` plus an optional header in the presets column.
 *
 * `DatePickerInput` has no slot above the presets. This wrapper uses the same `PickerInputBase`
 * path so `leadingColumn` can sit in that column without a third column.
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
  const pickerClassNames = classNames as never;
  const pickerStyles = styles as never;
  const picker = (
    <DatePicker
      {...calendarProps}
      __onPresetSelect={(preset) => {
        if (preset === null || Array.isArray(preset)) {
          return;
        }
        applyPreset(preset, isPresetDisabled, input.setValue);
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
      presets={leadingColumn ? undefined : presets}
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
      withPresets={Boolean(presets) || Boolean(leadingColumn)}
    >
      <DropdownBody
        header={leadingColumn}
        onSelect={(next) => applyPreset(next, isPresetDisabled, input.setValue)}
        picker={picker}
        presets={presets}
        stopPropagation={dropdownType === "popover"}
      />
    </PickerInputBase>
  );
}

export type { DatePickerInputWithLeadingColumnProps };
