import { Group, Progress, Stack, Text } from "@mantine/core";
import type { ReactNode } from "react";

interface StatusNotificationContentProps {
  /** Small buttons (`size="xs"`) in the color of the card. They sit in the footer, at the end. */
  actions?: ReactNode;
  /** What happens, or what the user can do. Every card has it. */
  children: ReactNode;
  /** How far the work is, such as `7 / 32`. Shows only while the work runs. */
  count?: string;
  /** The work runs: the card shows the count, and its buttons wait until the work pauses. */
  isWorking?: boolean;
  progress?: { color: string; label?: string; percent: number };
}

/**
 * The one layout of every card at the bottom right, under the title: the description, then a
 * footer with the progress bar and the buttons at the end. Pass it to
 * `statusNotificationTemplate`.
 *
 * Keep one card for work that can pause, and change `isWorking`. Then the bar moves between its
 * full and its narrow width, instead of one card replacing another.
 */
export function StatusNotificationContent({
  actions,
  children,
  count,
  isWorking = false,
  progress,
}: StatusNotificationContentProps): ReactNode {
  return (
    <Stack className="statusContent" gap="xs" mt={4}>
      <Group gap="xs" justify="space-between" wrap="nowrap">
        <Text c="dimmed" component="div" size="xs">
          {children}
        </Text>
        {isWorking && count ? (
          <Text c="dimmed" size="xs" style={{ whiteSpace: "nowrap" }}>
            {count}
          </Text>
        ) : null}
      </Group>
      <div className="statusFooter">
        {progress ? (
          <Progress
            aria-label={progress.label}
            className="statusProgress"
            color={progress.color}
            size="md"
            value={progress.percent}
          />
        ) : null}
        {actions === undefined ? null : (
          <div className="statusActions" data-hidden={isWorking || undefined} inert={isWorking}>
            <div className="statusActionsClip">
              <Group className="statusActionsRow" gap="xs" justify="flex-end">
                {actions}
              </Group>
            </div>
          </div>
        )}
      </div>
    </Stack>
  );
}
