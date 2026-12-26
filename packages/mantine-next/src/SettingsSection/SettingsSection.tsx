"use client";

import { Card, CardSection, Group, Text } from "@mantine/core";
import type { ReactElement, ReactNode } from "react";

export interface SettingsSectionProps {
  action?: ReactNode;
  children: ReactNode;
  /** A help control after the title. */
  help?: ReactNode;
  icon: ReactNode;
  id: string;
  title: string;
}

/**
 * Card shell of a settings page, with a titled header section.
 * It must stay a client component, so that Mantine's Card can identify its CardSection
 * children. Server component children lose their type references.
 */
export function SettingsSection({
  action,
  children,
  help,
  icon,
  id,
  title,
}: SettingsSectionProps): ReactElement {
  return (
    <Card id={id} shadow="sm" style={{ scrollMarginTop: "var(--mantine-spacing-md)" }} withBorder>
      <CardSection inheritPadding py="md" withBorder>
        <Group gap="sm" justify="space-between" wrap="nowrap">
          <Group gap="xs" style={{ minWidth: 0 }} wrap="nowrap">
            {icon}
            <Text fw={600} size="lg">
              {title}
            </Text>
            {help}
          </Group>
          {action}
        </Group>
      </CardSection>
      {children}
    </Card>
  );
}
