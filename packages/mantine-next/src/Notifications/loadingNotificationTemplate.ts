import { IconLoader2 } from "@tabler/icons-react";
import { createElement, type ReactNode } from "react";
import {
  buildNotificationPayload,
  type NotificationPayload,
  type NotificationTemplateProps,
} from "#Notifications/buildNotificationPayload.js";

export interface LoadingNotificationTemplateProps
  extends Omit<NotificationTemplateProps, "action"> {
  icon?: ReactNode;
}

/**
 * Builds a consistent loading notification payload.
 *
 * It never closes by itself and shows no progress line: the code does not know when the work
 * ends, so a countdown would lie. The code replaces it with `notifications.update`, using a
 * success or error payload. Those carry their own `autoClose`, so the countdown starts then.
 *
 * Takes no `action`. A loading notification is replaced by a success or error
 * notification; put the action on that one.
 */
export function loadingNotificationTemplate({
  title,
  description,
  id,
  radius = "xl",
  icon = createElement(IconLoader2, { className: "animate-spin", size: 18 }),
}: LoadingNotificationTemplateProps): NotificationPayload {
  return buildNotificationPayload({
    autoClose: false,
    color: "blue",
    description,
    icon,
    id,
    loading: true,
    radius,
    title,
  });
}
