"use client";

import { filterBySearchQuery } from "@bondery/helpers";
import {
  findTelephonePrefixOption,
  getTelephonePrefixSearchTexts,
  localizeTelephonePrefixLabel,
  TELEPHONE_PREFIX_OPTIONS,
} from "@bondery/helpers/phone";
import { intlTagForLocale } from "@bondery/schemas/locale";
import type { ReactNode } from "react";
import { SearchableComboboxPicker } from "@/components/shared/SearchableComboboxPicker";
import { SearchableComboboxPickerOption } from "@/components/shared/searchableComboboxItem";
import { useCurrentLocale } from "@/components/shell/localeProvider";
import { nonEmpty } from "@/lib/shared/nonEmpty";

interface TelephonePrefixPickerProps {
  ariaLabel?: string;
  description?: ReactNode;
  disabled?: boolean;
  dropdownWidth?: number | string;
  label?: ReactNode;
  onBlur?: (value: string) => void;
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  size?: "xs" | "sm" | "md" | "lg";
  style?: React.CSSProperties;
  value: string;
}

export function TelephonePrefixPicker({
  ariaLabel,
  description,
  disabled = false,
  dropdownWidth = 280,
  label,
  onBlur,
  onChange,
  placeholder,
  searchPlaceholder,
  size,
  style,
  value,
}: TelephonePrefixPickerProps) {
  const intlTag = intlTagForLocale(useCurrentLocale());
  const selected = findTelephonePrefixOption(value);
  const resolvedSearchPlaceholder = nonEmpty(searchPlaceholder) ?? nonEmpty(placeholder) ?? "";

  return (
    <SearchableComboboxPicker
      ariaLabel={ariaLabel}
      description={description}
      disabled={disabled}
      dropdownWidth={dropdownWidth}
      label={label}
      onBlur={onBlur}
      onChange={onChange}
      renderOptions={({ query, selectedValue }) =>
        filterBySearchQuery(TELEPHONE_PREFIX_OPTIONS, query, (option) =>
          getTelephonePrefixSearchTexts(option, intlTag),
        ).map((option) => (
          <SearchableComboboxPickerOption
            flag={option.flag}
            isSelected={option.value === selectedValue}
            key={option.value}
            main={option.displayPrefix}
            supporting={localizeTelephonePrefixLabel(option, intlTag)}
            value={option.value}
          />
        ))
      }
      searchPlaceholder={resolvedSearchPlaceholder}
      size={size}
      style={style}
      targetFallback={nonEmpty(value) ?? resolvedSearchPlaceholder}
      targetItem={
        selected
          ? {
              flag: selected.flag,
              main: selected.displayPrefix,
              supporting: localizeTelephonePrefixLabel(selected, intlTag),
            }
          : undefined
      }
      value={value}
    />
  );
}
