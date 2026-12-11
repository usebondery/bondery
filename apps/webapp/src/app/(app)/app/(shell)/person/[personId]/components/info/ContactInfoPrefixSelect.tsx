"use client";

import { TelephonePrefixPicker } from "@/components/shared/TelephonePrefixPicker";

interface ContactInfoPrefixSelectProps {
  ariaLabel?: string;
  onChange: (v: string) => void;
  style?: React.CSSProperties;
  value: string;
}

export function ContactInfoPrefixSelect({
  value,
  onChange,
  style,
  ariaLabel,
}: ContactInfoPrefixSelectProps) {
  return (
    <TelephonePrefixPicker
      ariaLabel={ariaLabel}
      onChange={onChange}
      size="sm"
      style={style}
      value={value}
    />
  );
}
