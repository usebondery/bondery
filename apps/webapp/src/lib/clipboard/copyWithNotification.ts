import {
  errorNotificationTemplate,
  successNotificationTemplate,
  writeToClipboard,
} from "@bondery/mantine-next";
import { notifications } from "@mantine/notifications";

interface CopyWithNotificationOptions {
  /** What the reader can do instead. */
  errorDescription: string;
  /** Names the thing: "Couldn't copy the email address". */
  errorTitle: string;
  successTitle: string;
  text: string;
}

/**
 * Copies text and reports the result in a notification. Use it when the control cannot show the
 * result, such as a menu item that closes its menu. A button that stays uses `CopyButton`.
 */
async function copyWithNotification({
  errorDescription,
  errorTitle,
  successTitle,
  text,
}: CopyWithNotificationOptions): Promise<void> {
  try {
    await writeToClipboard(text);
  } catch {
    notifications.show(
      errorNotificationTemplate({ description: errorDescription, title: errorTitle }),
    );
    return;
  }

  notifications.show(successNotificationTemplate({ reason: "invisible", title: successTitle }));
}

export { copyWithNotification };
