import { Group, Progress, Stack, Text } from "@mantine/core";
import type { ReactNode } from "react";

interface StatusNotificationContentProps {
  /** Small buttons (`size="xs"`) in the color of the card. They sit in the footer, at the end. */
  actions?: ReactNode;
  /** What happens, or what the user can do. Every card has it. */
  children: ReactNode;
  /** How far the work is, such as `7 / 32`. */
  count?: string;
  progress?: { color: string; label?: string; percent: number };
}

/**
 * The one layout of every card at the bottom right, under the title: the description with the
 * count at its end, the progress bar, then a footer with the buttons at the end. Pass it to
 * `statusNotificationTemplate`.
 */
export function StatusNotificationContent({
  actions,
  children,
  count,
  progress,
}: StatusNotificationContentProps): ReactNode {
  return (
    <Stack gap="xs" mt={4}>
      <Group gap="xs" justify="space-between" wrap="nowrap">
        <Text c="dimmed" component="div" size="xs">
          {children}
        </Text>
        {count ? (
          <Text c="dimmed" size="xs" style={{ whiteSpace: "nowrap" }}>
            {count}
          </Text>
        ) : null}
      </Group>
      {progress ? (
        <Progress
          aria-label={progress.label}
          color={progress.color}
          size="md"
          value={progress.percent}
        />
      ) : null}
      {actions === undefined ? null : (
        <Group gap="xs" justify="flex-end">
          {actions}
        </Group>
      )}
    </Stack>
  );
}
