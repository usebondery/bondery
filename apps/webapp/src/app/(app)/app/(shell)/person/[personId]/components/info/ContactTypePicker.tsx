"use client";

import type { CSSProperties } from "react";
import {
  SearchableOptionSelect,
  type SearchableOptionSelectOption,
} from "@/components/shared/SearchableOptionSelect";

interface ContactTypePickerProps {
  ariaLabel: string;
  disabled?: boolean;
  /** Visible label above the picker, for a form. */
  label?: string;
  onChange: (value: string) => void;
  options: ContactTypePickerOption[];
  style?: CSSProperties;
  value: string;
}

/** Compact searchable type picker used in contact info rows (phone, email, address). */
export function ContactTypePicker({
  ariaLabel,
  disabled = false,
  label,
  onChange,
  options,
  style,
  value,
}: ContactTypePickerProps) {
  return (
    <SearchableOptionSelect
      ariaLabel={ariaLabel}
      disabled={disabled}
      dropdownWidth={label ? undefined : 160}
      label={label}
      onChange={onChange}
      options={options}
      size="sm"
      style={style}
      value={value}
    />
  );
}

export type ContactTypePickerOption = SearchableOptionSelectOption;
