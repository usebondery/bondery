/** Waits and styles that make a capture of the app repeatable. */
import { expect, type Page } from "@playwright/test";

/** Waits until React is attached, no skeleton is left, and fonts and visible images are loaded. */
export async function waitForSettledPage(page: Page, timeout = 60_000): Promise<void> {
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const isHydrated = [...document.querySelectorAll("button, a")].some((element) =>
            Object.keys(element).some((key) => key.startsWith("__reactProps$")),
          );
          const isLoading = document.querySelector(".mantine-Skeleton-root") !== null;
          const areImagesReady = Array.from(document.images)
            .filter((image) => {
              const rect = image.getBoundingClientRect();
              return rect.width > 0 && rect.height > 0 && rect.top < window.innerHeight;
            })
            .every((image) => image.complete);
          return isHydrated && !isLoading && areImagesReady;
        }),
      { message: "page is hydrated, without skeletons, with its images", timeout },
    )
    .toBe(true);
  await page.evaluate(() => document.fonts.ready);
}

/**
 * Stops motion and hides the caret, notifications and dev tools, then lets the layout settle.
 * `hasNotifications` keeps the notifications, for a shot that is about one.
 */
export async function cleanForCapture(
  page: Page,
  { hasNotifications = false }: { hasNotifications?: boolean } = {},
): Promise<void> {
  const hidden = [
    "nextjs-portal",
    ".tsqd-parent-container",
    "[data-nextjs-toast]",
    "[data-nextjs-dev-tools-button]",
    "[data-next-badge-root]",
    ...(hasNotifications ? [] : [".mantine-Notifications-root", ".mantine-Notification-root"]),
  ];
  await page.addStyleTag({
    content: `
      *, *::before, *::after {
        animation: none !important;
        caret-color: transparent !important;
        transition: none !important;
      }
      ${hidden.join(", ")} { display: none !important; }
    `,
  });
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }),
  );
}
