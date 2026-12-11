"use client";

import { filterBySearchQuery } from "@bondery/helpers";
import type { CSSProperties, ReactNode } from "react";
import { useCommonTranslations } from "@/lib/i18n/generated/hooks";
import { nonEmpty } from "@/lib/shared/nonEmpty";
import { SearchableComboboxPicker } from "./SearchableComboboxPicker";
import { SearchableComboboxPickerOption } from "./searchableComboboxItem";

export interface SearchableOptionSelectOption {
  description?: ReactNode;
  disabled?: boolean;
  disabledTooltip?: string;
  icon?: ReactNode;
  label: string;
  value: string;
}

export interface SearchableOptionSelectProps {
  ariaLabel?: string;
  className?: string;
  description?: ReactNode;
  disabled?: boolean;
  dropdownWidth?: number | string;
  label?: ReactNode;
  loading?: boolean;
  onBlur?: (value: string) => void;
  onChange?: (value: string) => void;
  options: SearchableOptionSelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  size?: "xs" | "sm" | "md" | "lg";
  style?: CSSProperties;
  targetLeftSection?: ReactNode;
  value: string;
}

/**
 * Searchable single-value select over a fixed option list. Options may carry an
 * icon, a description line, and a disabled tooltip; the closed target shows the
 * selected option's icon and label, matching the shared picker styling.
 */
export function SearchableOptionSelect({
  ariaLabel,
  className,
  description,
  disabled = false,
  dropdownWidth,
  label,
  loading = false,
  onBlur,
  onChange,
  options,
  placeholder,
  searchPlaceholder,
  size,
  style,
  targetLeftSection,
  value,
}: SearchableOptionSelectProps) {
  const tCommon = useCommonTranslations();
  const selected = options.find((option) => option.value === value);
  const resolvedSearchPlaceholder =
    nonEmpty(searchPlaceholder) ?? nonEmpty(placeholder) ?? tCommon("actions.search");

  return (
    <SearchableComboboxPicker
      ariaLabel={ariaLabel}
      className={className}
      description={description}
      disabled={disabled}
      dropdownWidth={dropdownWidth}
      label={label}
      loading={loading}
      onBlur={onBlur}
      onChange={onChange}
      renderOptions={({ query, selectedValue }) =>
        filterBySearchQuery(options, query, (option) => [
          option.label,
          typeof option.description === "string" ? option.description : "",
        ]).map((option) => (
          <SearchableComboboxPickerOption
            description={option.description}
            disabled={option.disabled}
            disabledTooltip={option.disabledTooltip}
            icon={option.icon}
            isSelected={option.value === selectedValue}
            key={option.value}
            main={option.label}
            value={option.value}
          />
        ))
      }
      searchPlaceholder={resolvedSearchPlaceholder}
      size={size}
      style={style}
      targetFallback={placeholder}
      targetItem={selected ? { icon: selected.icon, main: selected.label } : undefined}
      targetLeftSection={targetLeftSection}
      value={value}
    />
  );
}
