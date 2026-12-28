"use client";

import { Box, Button, Group, Stack, Text } from "@mantine/core";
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
 * Title, optional second fact, and a Mantine action in one row.
 *
 * Mantine puts `message` in the description slot, so this Group is the only
 * way the text and the button can share a row. `notifications.hide(id)` closes
 * this notification. The caller must pass the same `id` the store uses.
 */
function NotificationMessage({
  action,
  description,
  id,
  title,
}: NotificationMessageProps): ReactElement {
  return (
    <Group align="center" gap="sm" justify="space-between" wrap="nowrap">
      <Stack flex={1} gap={2} miw={0}>
        <Text c="bright" fw={500} lh={1.45} size="sm">
          {title}
        </Text>
        {description ? (
          <Text c="dimmed" lh={1.45} size="sm">
            {description}
          </Text>
        ) : null}
      </Stack>
      <Box
        display="flex"
        flex="none"
        mih={{ base: "2.75rem", sm: "auto" }}
        style={{ alignItems: "center" }}
      >
        <Button
          onClick={() => {
            action.onClick();
            notifications.hide(id);
          }}
          size="compact-sm"
          variant="default"
        >
          {action.label}
        </Button>
      </Box>
    </Group>
  );
}

export type { NotificationActionProps, NotificationMessageProps };
export { NotificationMessage };
