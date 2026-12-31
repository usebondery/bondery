"use client";

import { Button, Flex, Stack, Text } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import type { ReactElement } from "react";

/**
 * A single follow-up action offered inside a notification.
 *
 * Keep the label imperative and specific to the result, such as
 * "View merged contact". Do not use a generic "Open" or "Details".
 */
interface NotificationActionProps {
  label: string;
  onClick: () => void;
}

interface NotificationMessageProps {
  action: NotificationActionProps;
  description?: string;
  id: string;
  title: string;
}

/**
 * Title, optional second fact, and a Mantine action.
 *
 * Below `xs` the action sits under the text. From `xs` it sits at the inline
 * end of the row. Mantine puts `message` in the description slot, so this Flex
 * is how the text and the button share one payload. `notifications.hide(id)`
 * closes this notification. The caller must pass the same `id` the store uses.
 */
function NotificationMessage({
  action,
  description,
  id,
  title,
}: NotificationMessageProps): ReactElement {
  return (
    <Flex
      align={{ base: "flex-start", xs: "center" }}
      direction={{ base: "column", xs: "row" }}
      gap={{ base: "xs", xs: "sm" }}
      justify="space-between"
    >
      <Stack flex={{ base: "none", xs: 1 }} gap={2} maw="100%" miw={0}>
        <Text c="bright" fw={500} lh={1.45} size="sm" style={{ overflowWrap: "anywhere" }}>
          {title}
        </Text>
        {description ? (
          <Text c="dimmed" lh={1.45} size="sm" style={{ overflowWrap: "anywhere" }}>
            {description}
          </Text>
        ) : null}
      </Stack>
      <Button
        className="notificationAction"
        flex="none"
        onClick={() => {
          action.onClick();
          notifications.hide(id);
        }}
        radius="xl"
        size="compact-sm"
        variant="default"
      >
        {action.label}
      </Button>
    </Flex>
  );
}

export type { NotificationActionProps, NotificationMessageProps };
export { NotificationMessage };
