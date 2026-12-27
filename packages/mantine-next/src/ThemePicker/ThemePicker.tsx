"use client";

import { Group, SegmentedControl, Stack, Text, Tooltip, VisuallyHidden } from "@mantine/core";
import { IconMoon, IconSettings, IconSun } from "@tabler/icons-react";
import type { ReactElement, ReactNode } from "react";

interface ThemePickerLabels {
  dark: string;
  light: string;
  system: string;
  title: ReactNode;
}

const defaultLabels: ThemePickerLabels = {
  dark: "Dark",
  light: "Light",
  system: "System",
  title: "Theme",
};

const ICON_SIZE_LABELED = 14;
const ICON_SIZE_ICONS = 16;

function ThemeSegmentLabel({
  icon: Icon,
  iconsOnly,
  label,
}: {
  icon: typeof IconSun;
  iconsOnly: boolean;
  label: string;
}): ReactElement {
  if (iconsOnly) {
    return (
      <Tooltip label={label}>
        <Group gap={0} justify="center" wrap="nowrap">
          <VisuallyHidden>{label}</VisuallyHidden>
          <Icon aria-hidden size={ICON_SIZE_ICONS} />
        </Group>
      </Tooltip>
    );
  }

  return (
    <Group gap={6} justify="center" wrap="nowrap">
      <Icon size={ICON_SIZE_LABELED} />
      <Text size="sm">{label}</Text>
    </Group>
  );
}

export type ThemePreference = "light" | "dark" | "auto";

export interface ThemePickerProps {
  className?: string;
  /** Leave out the visible title, for example when the settings row already shows it. */
  hideTitle?: boolean;
  labels?: Partial<ThemePickerLabels>;
  onChange: (value: ThemePreference) => void;
  value: ThemePreference;
  /** Icon-only segments with tooltips. Default shows icon plus label. */
  variant?: "labeled" | "icons";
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
  className,
  hideTitle = false,
  variant = "labeled",
}: ThemePickerProps): ReactElement {
  const resolvedLabels = {
    ...defaultLabels,
    ...labels,
  };
  const iconsOnly = variant === "icons";
  const ariaLabel = typeof resolvedLabels.title === "string" ? resolvedLabels.title : undefined;

  return (
    <Stack className={className} gap={4}>
      {iconsOnly || hideTitle ? null : (
        <Text fw={500} size="sm">
          {resolvedLabels.title}
        </Text>
      )}
      <SegmentedControl
        aria-label={ariaLabel}
        data={[
          {
            label: (
              <ThemeSegmentLabel
                icon={IconSun}
                iconsOnly={iconsOnly}
                label={resolvedLabels.light}
              />
            ),
            value: "light",
          },
          {
            label: (
              <ThemeSegmentLabel
                icon={IconMoon}
                iconsOnly={iconsOnly}
                label={resolvedLabels.dark}
              />
            ),
            value: "dark",
          },
          {
            label: (
              <ThemeSegmentLabel
                icon={IconSettings}
                iconsOnly={iconsOnly}
                label={resolvedLabels.system}
              />
            ),
            value: "auto",
          },
        ]}
        onChange={(nextValue) => {
          if (nextValue === "light" || nextValue === "dark" || nextValue === "auto") {
            onChange(nextValue);
          }
        }}
        size={iconsOnly ? "sm" : undefined}
        value={value}
      />
    </Stack>
  );
}
