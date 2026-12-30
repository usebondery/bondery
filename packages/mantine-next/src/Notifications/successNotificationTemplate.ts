import { IconCheck } from "@tabler/icons-react";
import { createElement, type ReactNode } from "react";
import {
  buildNotificationPayload,
  type NotificationAction,
  type NotificationPayload,
} from "#Notifications/buildNotificationPayload.js";

interface SuccessNotificationSharedProps {
  description?: string;
  icon?: ReactNode;
  id?: string;
  radius?: string | number;
  title: string;
}

/**
 * Question 3: Is the result somewhere else? The user stays here, so the
 * notification must offer a way to the result.
 */
interface SuccessNotificationElsewhereProps extends SuccessNotificationSharedProps {
  action: NotificationAction;
  reason: "elsewhere";
}

/**
 * Question 4: Is the result invisible? Clipboard, email sent, and similar.
 * Prefer feedback on the control when the control can show it.
 */
interface SuccessNotificationInvisibleProps extends SuccessNotificationSharedProps {
  action?: never;
  reason: "invisible";
}

/**
 * Question 5: Did it take long enough to look away? Replace a loading
 * notification with `notifications.update`. Hide the loading notification
 * when the result needs no toast.
 */
interface SuccessNotificationLongRunningProps extends SuccessNotificationSharedProps {
  action?: NotificationAction;
  reason: "long-running";
}

type SuccessNotificationTemplateProps =
  | SuccessNotificationElsewhereProps
  | SuccessNotificationInvisibleProps
  | SuccessNotificationLongRunningProps;

type SuccessReason = SuccessNotificationTemplateProps["reason"];
type UndoIsNotAReason = "undo" extends SuccessReason ? never : true;

/**
 * Builds a consistent success notification payload.
 *
 * `reason` chooses the framework class. It is not passed to Mantine. Without a
 * reason the call does not compile. Undo is not a reason: it is not available
 * yet (Plane MAIN-436).
 *
 * Copy: the title is the message. `description` is only a second useful fact.
 */
function successNotificationTemplate({
  action,
  title,
  description,
  id,
  radius = "xl",
  icon = createElement(IconCheck, { size: 18 }),
}: SuccessNotificationTemplateProps): NotificationPayload {
  return buildNotificationPayload({
    action,
    color: "green",
    description,
    icon,
    id,
    radius,
    title,
  });
}

export type { SuccessNotificationTemplateProps };
export { successNotificationTemplate };
export const SUCCESS_REASON_FORBIDS_UNDO: UndoIsNotAReason = true;
