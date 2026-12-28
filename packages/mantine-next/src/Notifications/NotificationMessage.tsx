import type { ReactElement } from "react";
import { closeOwningNotification } from "#Notifications/closeOwningNotification.js";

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
  action?: NotificationActionProps;
  description?: string;
}

/**
 * Notification body: an optional second fact, with the action at the inline
 * end when present. `display: contents` on the wrapper lets the title, the
 * fact, and the action share one grid on the Mantine body.
 */
function NotificationMessage({
  action,
  description,
}: NotificationMessageProps): ReactElement | null {
  if (!description && !action) {
    return null;
  }

  return (
    <div className="notificationMessage">
      {description ? <div className="notificationMessageCopy">{description}</div> : null}
      {action ? (
        <button
          className="notificationAction"
          onClick={(event) => {
            action.onClick();
            closeOwningNotification(event.currentTarget);
          }}
          type="button"
        >
          {action.label}
        </button>
      ) : null}
    </div>
  );
}

export type { NotificationActionProps, NotificationMessageProps };
export { NotificationMessage };
