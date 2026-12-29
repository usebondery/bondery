"use client";

import type { TimeFormatPreference } from "@bondery/schemas";
import { SegmentedControl } from "@mantine/core";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";

interface TimeFormatPickerProps {
  onChange: (nextFormat: TimeFormatPreference) => void;
  value: TimeFormatPreference;
}

export function TimeFormatPicker({ value, onChange }: TimeFormatPickerProps) {
  const t = useSettingsPageTranslations("Preferences");

  return (
    <SegmentedControl
      data={[
        { label: t("TimeFormat24h"), value: "24h" },
        { label: t("TimeFormat12h"), value: "12h" },
      ]}
      fullWidth
      onChange={(nextValue) => {
        if (nextValue !== "24h" && nextValue !== "12h") {
          return;
        }

        onChange(nextValue);
      }}
      value={value}
    />
  );
}
