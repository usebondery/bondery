import type { NotificationData } from "@mantine/notifications";
import type { ReactNode } from "react";
import { ACTION_NOTIFICATION_AUTO_CLOSE_MS } from "#Notifications/notificationsProps.js";

/** Blue is LinkedIn or neutral, green is the map, gray waits, red failed. */
type StatusNotificationColor = "blue" | "gray" | "green" | "red";

type StatusNotificationPayload = {
  autoClose: number | false;
  color: StatusNotificationColor;
  id: string;
  loading: false;
  message: ReactNode;
  radius: "md";
  styles?: NotificationData["styles"];
  title: string;
  withCloseButton: boolean;
};

/** The close button sits in the corner, so the buttons of every card end at the same edge. */
const CLOSABLE_STYLES = {
  closeButton: { insetBlockStart: 8, insetInlineEnd: 8, position: "absolute" },
  title: { paddingInlineEnd: 24 },
} satisfies NotificationData["styles"];

export interface StatusNotificationTemplateProps {
  color?: StatusNotificationColor;
  id: string;
  /** Shows a close button. Only for a state in which nothing runs. */
  isClosable?: boolean;
  /** The work ended. The card can be closed, and closes by itself. */
  isResult?: boolean;
  message: ReactNode;
  title: string;
}

/**
 * Builds a card for the bottom-right corner: background work, its result, or a tip.
 *
 * Unlike the other notification templates, this one:
 * - Has a color bar and no icon. Its body is a `StatusNotificationContent`.
 * - Stays open, unless `isResult` is set
 * - Hides the close button, unless `isClosable` or `isResult` is set
 * - Accepts a ReactNode as `message`, enabling live-updating content components
 *   that re-render themselves via store subscriptions without needing `update()`
 *
 * @param id - Stable identifier used to show/update/hide the same notification
 * @param title - Short heading shown above the message content
 * @param message - ReactNode rendered as the notification body
 * @param color - Accent color, `"blue"` by default
 * @param isClosable - Shows a close button when nothing runs
 * @param isResult - Closes by itself, because the work ended
 */
export function statusNotificationTemplate({
  color = "blue",
  id,
  isClosable = false,
  isResult = false,
  title,
  message,
}: StatusNotificationTemplateProps): StatusNotificationPayload {
  const withCloseButton = isClosable || isResult;
  return {
    autoClose: isResult && ACTION_NOTIFICATION_AUTO_CLOSE_MS,
    color,
    id,
    loading: false,
    message,
    radius: "md" as const,
    ...(withCloseButton && { styles: CLOSABLE_STYLES }),
    title,
    withCloseButton,
  };
}
