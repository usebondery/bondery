"use client";

import { buttonSectionWidth } from "@bondery/mantine-next";
import { Input } from "@mantine/core";
import { cn } from "cn";
import type { ReactNode } from "react";
import { contactFieldStyles as styles } from "./contactFieldStyles";

interface EmailFieldProps {
  "aria-label"?: string;
  autoFocus?: boolean;
  disabled?: boolean;
  hasError?: boolean;
  onBlur?: () => void;
  onChange: (value: string) => void;
  onEnter?: () => void;
  placeholder?: string;
  rightSection?: ReactNode;
  value: string;
}

/** Email address with the email keyboard on a phone. The caller decides when to save. */
export function EmailField({
  "aria-label": ariaLabel,
  autoFocus,
  disabled,
  hasError,
  onBlur,
  onChange,
  onEnter,
  placeholder,
  rightSection,
  value,
}: EmailFieldProps) {
  return (
    <Input
      aria-label={ariaLabel}
      autoCapitalize="none"
      autoComplete="off"
      autoFocus={autoFocus}
      className={cn(styles.grow, styles.touch)}
      dir="ltr"
      disabled={disabled}
      error={hasError}
      onBlur={onBlur}
      onChange={(event) => onChange(event.currentTarget.value)}
      onKeyDown={(event) => {
        if (event.key === "Enter" && onEnter) {
          event.preventDefault();
          onEnter();
        }
      }}
      placeholder={placeholder}
      rightSection={rightSection}
      rightSectionPointerEvents="all"
      rightSectionWidth={buttonSectionWidth(1)}
      size="sm"
      type="email"
      value={value}
    />
  );
}
