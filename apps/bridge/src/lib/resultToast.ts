import {
  BONDERY_NOTIFICATIONS_PROPS,
  errorNotificationTemplate,
  successNotificationTemplate,
} from "@bondery/mantine-next/Notifications";
import { notifications } from "@mantine/notifications";
import bridgeI18n from "./i18n/i18n";

/** The toast of a command that did not work. One id, so a second failure replaces the first. */
const FAILED_TOAST_ID = "bridge-failed";

interface ResultToast {
  /** One id per kind of result. */
  id: string;
  message: string;
  /** "Error" or "Success" in the current language when absent. */
  title?: string;
}

/** `show` ignores an id that is open, so the old toast goes first. */
function replace(id: string, payload: ReturnType<typeof errorNotificationTemplate>) {
  notifications.hide(id);
  notifications.show({ ...payload, autoClose: BONDERY_NOTIFICATIONS_PROPS.autoClose, id });
}

function showErrorToast({ id, message, title }: ResultToast): void {
  replace(
    id,
    errorNotificationTemplate({
      description: message,
      title: title ?? bridgeI18n.t("feedback.errorTitle", { ns: "common" }),
    }),
  );
}

function showSuccessToast({ id, message, title }: ResultToast): void {
  replace(
    id,
    successNotificationTemplate({
      description: message,
      title: title ?? bridgeI18n.t("feedback.successTitle", { ns: "common" }),
    }),
  );
}

/** "That didn't work. Try again." */
function showFailedToast(): void {
  showErrorToast({ id: FAILED_TOAST_ID, message: bridgeI18n.t("Common.Failed", { ns: "Bridge" }) });
}

/** Call it when the user tries again, so no old result sits next to the new attempt. */
function hideToast(id: string = FAILED_TOAST_ID): void {
  notifications.hide(id);
}

export type { ResultToast };
export { FAILED_TOAST_ID, hideToast, showErrorToast, showFailedToast, showSuccessToast };
