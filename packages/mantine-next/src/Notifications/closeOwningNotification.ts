const NOTIFICATION_ROOT = "[data-mantine-notification]";
const NOTIFICATION_CLOSE = "[data-notification-close]";

interface ClosableRoot {
  querySelector: (selector: string) => { click: () => void } | null;
}

interface ClosableStart {
  closest: (selector: string) => ClosableRoot | null;
}

function isClosableStart(value: unknown): value is ClosableStart {
  return Boolean(
    value && typeof value === "object" && "closest" in value && typeof value.closest === "function",
  );
}

/**
 * Clicks the close control of the notification that contains `start`.
 *
 * An action must dismiss its notification. The template does not know the
 * store id after a caller spreads a different `id` onto an update, so the
 * click walks up to the rendered notification instead.
 */
function closeOwningNotification(start: EventTarget | null): void {
  if (!isClosableStart(start)) {
    return;
  }

  start.closest(NOTIFICATION_ROOT)?.querySelector(NOTIFICATION_CLOSE)?.click();
}

export { closeOwningNotification, NOTIFICATION_CLOSE, NOTIFICATION_ROOT };
