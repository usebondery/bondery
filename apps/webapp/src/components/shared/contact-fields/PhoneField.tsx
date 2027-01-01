"use client";

import { getTelephoneReactMaskExpression, parsePhoneNumber } from "@bondery/helpers/phone";
import { buttonSectionWidth } from "@bondery/mantine-next";
import { Group, Input } from "@mantine/core";
import { cn } from "cn";
import type { ClipboardEvent, KeyboardEvent, ReactNode } from "react";
import { IMaskInput } from "react-imask";
import { TelephonePrefixPicker } from "@/components/shared/TelephonePrefixPicker";
import { useContactInfoTranslations } from "@/lib/i18n/generated/hooks";
import { readPastedPhone } from "@/lib/phone/readPastedPhone";
import { contactFieldStyles as styles } from "./contactFieldStyles";
import { OutsideInputWrapper } from "./OutsideInputWrapper";

interface PhoneFieldProps {
  "aria-label"?: string;
  autoFocus?: boolean;
  "data-field"?: string;
  disabled?: boolean;
  hasError?: boolean;
  onBlur?: () => void;
  onEnter?: () => void;
  onEscape?: () => void;
  /** `prefix` is set only when the typed or pasted number brings its own country code. */
  onNumberChange: (next: { prefix?: string; value: string }) => void;
  /** Runs after a paste, with the raw text. */
  onPaste?: (raw: string) => void;
  onPrefixChange: (prefix: string) => void;
  placeholder?: string;
  prefix: string;
  rightSection?: ReactNode;
  value: string;
}

/**
 * Country code and phone number. A pasted number or WhatsApp link fills both. The caller decides
 * when to save.
 */
export function PhoneField({
  "aria-label": ariaLabel,
  autoFocus,
  "data-field": dataField,
  disabled,
  hasError,
  onBlur,
  onEnter,
  onEscape,
  onNumberChange,
  onPaste,
  onPrefixChange,
  placeholder,
  prefix,
  rightSection,
  value,
}: PhoneFieldProps) {
  const t = useContactInfoTranslations();

  const handleAccept = (accepted: string) => {
    const parsed = accepted.includes("+") ? parsePhoneNumber(accepted) : null;
    onNumberChange(
      parsed
        ? { prefix: parsed.dialCode, value: parsed.number }
        : { value: accepted.replace(/\D/gu, "") },
    );
  };

  const handlePaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const raw = event.clipboardData.getData("text");
    const pasted = readPastedPhone(raw, prefix);
    // Without a number and without a listener, the browser pastes and the mask keeps the digits.
    if (!raw.trim() || !(pasted || onPaste)) {
      return;
    }
    event.preventDefault();
    if (pasted) {
      onNumberChange(pasted);
    }
    onPaste?.(raw);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const handler = { Enter: onEnter, Escape: onEscape }[event.key];
    if (handler) {
      event.preventDefault();
      handler();
    }
  };

  return (
    <Group className={cn(styles.grow, styles.touch)} gap="xs" wrap="nowrap">
      <div className={styles.prefix}>
        {/* The label and the error of a surrounding Input.Wrapper belong to the number. */}
        <OutsideInputWrapper>
          <TelephonePrefixPicker
            ariaLabel={t("PhonePrefixAccessibilityLabel")}
            disabled={disabled}
            onChange={onPrefixChange}
            searchPlaceholder={t("PhonePrefixSearchPlaceholder")}
            size="sm"
            value={prefix}
          />
        </OutsideInputWrapper>
      </div>
      <Input
        aria-label={ariaLabel}
        autoComplete="off"
        autoFocus={autoFocus}
        className={styles.grow}
        component={IMaskInput}
        data-field={dataField}
        dir="ltr"
        disabled={disabled}
        error={hasError}
        inputMode="tel"
        mask={getTelephoneReactMaskExpression(prefix)}
        onAccept={handleAccept}
        onBlur={onBlur}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        placeholder={placeholder}
        rightSection={rightSection}
        rightSectionPointerEvents="all"
        rightSectionWidth={buttonSectionWidth(1)}
        size="sm"
        type="tel"
        unmask
        value={value}
      />
    </Group>
  );
}
