import { randomId } from "@mantine/hooks";
import type { NotificationData } from "@mantine/notifications";
import type { ReactNode } from "react";
import { NotificationMessage } from "#Notifications/NotificationMessage.js";
import {
  ACTION_NOTIFICATION_AUTO_CLOSE_MS,
  BONDERY_NOTIFICATIONS_PROPS,
} from "#Notifications/notificationsProps.js";

/**
 * A follow-up action offered inside a notification.
 *
 * Use an action when an operation changes something the user cannot see. The
 * label names the destination, such as "View merged contact".
 */
interface NotificationAction {
  label: string;
  onClick: () => void;
}

/** Props shared by every notification template. */
interface NotificationTemplateProps {
  /**
   * Optional follow-up action, rendered at the inline end of the message.
   *
   * Offer one when a write succeeds but its result is not on screen, so the
   * user can reach what they just created or changed.
   */
  action?: NotificationAction;
  /**
   * A second useful fact under the title. Omit it when the title is enough.
   * The title is the message.
   */
  description?: string;
  icon?: ReactNode;
  /**
   * Store id. Pass the same value into a replacement template when you call
   * `notifications.update`. Defaults to `randomId()`.
   */
  id?: string;
  radius?: string | number;
  title: string;
}

/**
 * A Mantine `notifications.show` payload, minus the per-template color.
 *
 * A `type` alias (not an `interface`) on purpose: TypeScript gives object-literal
 * type aliases an implicit index signature, which `NotificationData` requires for
 * its `data-${string}` keys. An `interface` would be rejected there.
 */
type NotificationPayload = {
  /**
   * How long the notification stays open, in milliseconds, or `false` when code closes it.
   *
   * Every payload carries it, never leaving it to the host default. `notifications.update`
   * merges shallowly, so a loading notification (`false`) that is replaced by a success or error
   * payload keeps `false` unless the new payload sets a number. A missing value would leave the
   * replacement open for good.
   */
  autoClose: number | false;
  color: string;
  id: string;
  icon: ReactNode;
  loading: boolean;
  message: ReactNode;
  radius: string | number;
  /**
   * Styles API of Mantine `Notification`. Set only when the payload has an
   * action, so the 44px tap area of the button is not clipped.
   */
  styles?: NotificationData["styles"];
  title?: string;
};

interface BuildNotificationPayloadProps extends NotificationTemplateProps {
  autoClose?: number | false;
  color: string;
  icon: ReactNode;
  loading?: boolean;
  radius: string | number;
}

function resolveAutoClose({
  action,
  autoClose,
}: {
  action?: NotificationAction;
  autoClose?: number | false;
}): number | false {
  if (autoClose !== undefined) {
    return autoClose;
  }
  if (action) {
    return ACTION_NOTIFICATION_AUTO_CLOSE_MS;
  }
  return BONDERY_NOTIFICATIONS_PROPS.autoClose;
}

/**
 * Builds the payload shared by every notification template.
 *
 * One place owns the field mapping, so a new field (an action, a priority, a
 * progress flag) reaches every template at once and the templates only choose a
 * color, an icon, and a default radius.
 */
function buildNotificationPayload({
  action,
  autoClose,
  color,
  description,
  icon,
  id = randomId(),
  loading = false,
  radius,
  title,
}: BuildNotificationPayloadProps): NotificationPayload {
  if (action) {
    return {
      autoClose: resolveAutoClose({ action, autoClose }),
      color,
      icon,
      id,
      loading,
      message: (
        <NotificationMessage action={action} description={description} id={id} title={title} />
      ),
      radius,
      styles: {
        body: { overflow: "visible" },
        description: { overflow: "visible" },
      },
      title: undefined,
    };
  }

  return {
    autoClose: resolveAutoClose({ action, autoClose }),
    color,
    icon,
    id,
    loading,
    message: description ?? "",
    radius,
    title,
  };
}

export type { NotificationAction, NotificationPayload, NotificationTemplateProps };
export { buildNotificationPayload };
