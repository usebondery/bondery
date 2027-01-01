"use client";

import { PhoneField } from "@/components/shared/contact-fields/PhoneField";
import type { SocialFieldKey } from "../../hooks/useSocialFieldEditor";

interface SocialPhoneInputProps {
  autoFocus?: boolean;
  disabled?: boolean;
  field: Extract<SocialFieldKey, "whatsapp" | "signal">;
  label: string;
  onCommit: () => void;
  onDiscard: () => void;
  onPaste?: (raw: string) => void;
  onPrefixChange: (value: string) => void;
  onValueChange: (value: string) => void;
  placeholder: string;
  prefix: string;
  value: string;
}

export function SocialPhoneInput({
  field,
  label,
  placeholder,
  value,
  prefix,
  disabled,
  autoFocus,
  onPrefixChange,
  onValueChange,
  onPaste,
  onCommit,
  onDiscard,
}: SocialPhoneInputProps) {
  return (
    <PhoneField
      aria-label={label}
      autoFocus={autoFocus}
      data-field={field}
      disabled={disabled}
      onEnter={onCommit}
      onEscape={onDiscard}
      onNumberChange={(next) => {
        if (next.prefix) {
          onPrefixChange(next.prefix);
        }
        onValueChange(next.value);
      }}
      onPaste={onPaste}
      onPrefixChange={onPrefixChange}
      placeholder={placeholder}
      prefix={prefix}
      value={value}
    />
  );
}
