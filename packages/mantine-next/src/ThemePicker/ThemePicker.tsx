"use client";

import { Group, SegmentedControl, Stack, Text } from "@mantine/core";
import { IconMoon, IconSettings, IconSun } from "@tabler/icons-react";
import type { ReactElement, ReactNode } from "react";

interface ThemePickerLabels {
  dark: string;
  light: string;
  system: string;
  /** Text above the control. Pass null when the surrounding row has the title. */
  title: ReactNode;
}

const defaultLabels: ThemePickerLabels = {
  dark: "Dark",
  light: "Light",
  system: "System",
  title: "Theme",
};

const ICON_SIZE = 14;

function ThemeSegmentLabel({
  icon: Icon,
  label,
}: {
  icon: typeof IconSun;
  label: string;
}): ReactElement {
  return (
    <Group gap={6} justify="center" wrap="nowrap">
      <Icon aria-hidden size={ICON_SIZE} />
      <Text size="sm">{label}</Text>
    </Group>
  );
}

export type ThemePreference = "light" | "dark" | "auto";

export interface ThemePickerProps {
  /** Accessible name of the control. Defaults to `labels.title` when that is text. */
  ariaLabel?: string;
  className?: string;
  labels?: Partial<ThemePickerLabels>;
  onChange: (value: ThemePreference) => void;
  value: ThemePreference;
}

/**
 * Shared theme preference picker UI (light, dark, system).
 *
 * This is a controlled component: parent owns value and side effects.
 */
export function ThemePicker({
  value,
  onChange,
  labels,
  ariaLabel,
  className,
}: ThemePickerProps): ReactElement {
  const resolvedLabels = {
    ...defaultLabels,
    ...labels,
  };
  const titleText = typeof resolvedLabels.title === "string" ? resolvedLabels.title : undefined;

  return (
    <Stack className={className} gap={4}>
      {resolvedLabels.title === null ? null : (
        <Text fw={500} size="sm">
          {resolvedLabels.title}
        </Text>
      )}
      <SegmentedControl
        aria-label={ariaLabel ?? titleText}
        data={[
          {
            label: <ThemeSegmentLabel icon={IconSun} label={resolvedLabels.light} />,
            value: "light",
          },
          {
            label: <ThemeSegmentLabel icon={IconMoon} label={resolvedLabels.dark} />,
            value: "dark",
          },
          {
            label: <ThemeSegmentLabel icon={IconSettings} label={resolvedLabels.system} />,
            value: "auto",
          },
        ]}
        onChange={(nextValue) => {
          if (nextValue === "light" || nextValue === "dark" || nextValue === "auto") {
            onChange(nextValue);
          }
        }}
        value={value}
      />
    </Stack>
  );
}
