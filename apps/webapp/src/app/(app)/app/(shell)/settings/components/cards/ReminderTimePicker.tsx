"use client";

import { TimePicker } from "@mantine/dates";
import { IconBell } from "@tabler/icons-react";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { useDateFormatter } from "@/lib/i18n/useDateFormatter";
import { parseReminderPickerInput } from "./reminderTimeValue";

interface ReminderTimePickerProps {
  onBlur: () => void;
  onChange: (nextValue: string) => void;
  timeFormat: "24h" | "12h";
  value: string;
}

export function ReminderTimePicker({
  value,
  onChange,
  onBlur,
  timeFormat,
}: ReminderTimePickerProps) {
  const t = useSettingsPageTranslations("Preferences");
  const formatter = useDateFormatter();

  const presetGroups = [
    {
      label: t("PresetMorning"),
      values: ["06:00", "07:00", "08:00", "09:00", "10:00"],
    },
    {
      label: t("PresetAfternoon"),
      values: ["12:00", "13:00", "14:00", "15:00", "16:00"],
    },
    {
      label: t("PresetEvening"),
      values: ["18:00", "19:00", "20:00", "21:00", "22:00"],
    },
  ];

  return (
    <TimePicker
      amPmLabels={formatter.amPmLabels()}
      format={timeFormat}
      key={timeFormat}
      leftSection={<IconBell size={16} />}
      minutesStep={60}
      onBlur={onBlur}
      onChange={(nextValue) => {
        if (!nextValue) {
          return;
        }

        const parsedValue = parseReminderPickerInput(nextValue);
        if (!parsedValue) {
          return;
        }

        onChange(parsedValue);
      }}
      presets={presetGroups}
      value={value}
      w="100%"
      withDropdown
    />
  );
}
