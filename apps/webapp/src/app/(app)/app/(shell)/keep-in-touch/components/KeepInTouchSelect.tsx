"use client";

import { Stack, Text } from "@mantine/core";
import { IconHeartHandshake } from "@tabler/icons-react";
import { SearchableOptionSelect } from "@/components/shared/SearchableOptionSelect";
import { useKeepInTouchTranslations } from "@/lib/i18n/generated/hooks";
import { useDateFormatter } from "@/lib/i18n/useDateFormatter";
import { KEEP_IN_TOUCH_PRESETS } from "../utils/keepInTouchConfig";

interface KeepInTouchSelectProps {
  ariaLabel?: string;
  /**
   * When true, renders a compact xs select with no label or icon.
   * Use in dense list contexts such as the Keep-in-touch page rows.
   */
  compact?: boolean;
  disabled?: boolean;
  /**
   * When true (full mode only), shows the existing Due today text.
   * Used when the person has a cadence and no last interaction.
   */
  dueTodayWithoutInteraction?: boolean;
  /**
   * When provided (full mode only), shows a "Next due: {date}" hint below the select.
   */
  nextDueDate?: Date | null;
  onChange: (value: string | null) => void;
  /** Current value: frequency days as string (e.g. "7") or "none" */
  value: string | null;
}

/**
 * A localised select for choosing a keep-in-touch frequency preset.
 *
 * @param compact  - When true renders an xs select without label or icon.
 * @param nextDueDate - Optional next due date shown as a hint in full mode.
 */
export function KeepInTouchSelect({
  value,
  onChange,
  disabled,
  compact = false,
  dueTodayWithoutInteraction = false,
  nextDueDate,
  ariaLabel,
}: KeepInTouchSelectProps) {
  const t = useKeepInTouchTranslations();
  const formatter = useDateFormatter();

  const data = [
    ...KEEP_IN_TOUCH_PRESETS.map((preset) => ({
      label: t(preset.labelKey),
      value: preset.value,
    })),
    { label: t("FrequencyNone"), value: "none" },
  ];

  const select = (
    <SearchableOptionSelect
      ariaLabel={ariaLabel}
      disabled={disabled}
      dropdownWidth={compact ? 220 : undefined}
      label={compact ? undefined : t("Label")}
      onChange={onChange}
      options={data}
      size={compact ? "xs" : "sm"}
      style={compact ? { width: 150 } : undefined}
      targetLeftSection={<IconHeartHandshake size={compact ? 14 : 16} />}
      value={value ?? "none"}
    />
  );

  if (compact) {
    return select;
  }

  const formattedNextDue = nextDueDate ? formatter.formatDate(nextDueDate, "short") : null;
  let dueHint: string | null = null;
  if (dueTodayWithoutInteraction) {
    dueHint = t("DueToday");
  } else if (formattedNextDue) {
    dueHint = `${t("NextDue")}: ${formattedNextDue}`;
  }

  return (
    <Stack gap={4}>
      {select}
      {dueHint ? (
        <Text c="dimmed" size="xs">
          {dueHint}
        </Text>
      ) : null}
    </Stack>
  );
}
