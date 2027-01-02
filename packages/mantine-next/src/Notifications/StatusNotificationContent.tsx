import { Group, Progress, Stack, Text } from "@mantine/core";
import type { ReactNode } from "react";

interface StatusNotificationContentProps {
  /** Small buttons (`size="xs"`) in the color of the card. They sit at the bottom right. */
  actions?: ReactNode;
  /** What happens, or what the user can do. */
  children?: ReactNode;
  /** How far the work is, such as `7 / 32`. */
  count?: string;
  progress?: { color: string; label?: string; percent: number };
}

/**
 * The one layout of every card at the bottom right, under the title: text at the start, the count
 * or the buttons at the end, and the progress bar below. Pass it to `statusNotificationTemplate`.
 *
 * On a narrow screen the buttons go under the text and stay at the end.
 */
export function StatusNotificationContent({
  actions,
  children,
  count,
  progress,
}: StatusNotificationContentProps): ReactNode {
  const hasActions = actions !== undefined;
  const hasText = children !== undefined && children !== null;

  return (
    <Stack gap="xs" mt={4}>
      <Group align="center" gap="xs" justify="space-between" wrap={hasActions ? "wrap" : "nowrap"}>
        {hasText ? (
          <Text c="dimmed" component="div" flex="1 1 8rem" size="xs">
            {children}
          </Text>
        ) : null}
        {count ? (
          <Text c="dimmed" size="xs" style={{ whiteSpace: "nowrap" }}>
            {count}
          </Text>
        ) : null}
        {hasActions ? (
          <Group gap="xs" ml="auto" style={{ alignSelf: "flex-end" }} wrap="nowrap">
            {actions}
          </Group>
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
    </Stack>
  );
}
