import type { ReactNode } from "react";

/** Blue is LinkedIn or neutral, green is the map, gray waits, red failed. */
type StatusNotificationColor = "blue" | "gray" | "green" | "red";

type StatusNotificationPayload = {
  autoClose: false;
  color: StatusNotificationColor;
  id: string;
  loading: false;
  message: ReactNode;
  radius: "md";
  title: string;
  withCloseButton: boolean;
};

export interface StatusNotificationTemplateProps {
  color?: StatusNotificationColor;
  id: string;
  /** Shows a close button. Only for a state in which nothing runs. */
  isClosable?: boolean;
  message: ReactNode;
  title: string;
}

/**
 * Builds a notification payload for persistent status/progress indicators.
 *
 * Unlike other notification templates, this one:
 * - Never auto-closes (controlled programmatically via show/hide)
 * - Hides the close button, unless `isClosable` is set
 * - Accepts a ReactNode as `message`, enabling live-updating content components
 *   that re-render themselves via store subscriptions without needing `update()`
 *
 * @param id - Stable identifier used to show/update/hide the same notification
 * @param title - Short heading shown above the message content
 * @param message - ReactNode rendered as the notification body
 * @param color - Accent color, `"blue"` by default
 * @param isClosable - Shows a close button when nothing runs
 */
export function statusNotificationTemplate({
  color = "blue",
  id,
  isClosable = false,
  title,
  message,
}: StatusNotificationTemplateProps): StatusNotificationPayload {
  return {
    autoClose: false as const,
    color,
    id,
    loading: false,
    message,
    radius: "md" as const,
    title,
    withCloseButton: isClosable,
  };
}
