import type { Page } from "@playwright/test";
import { waitForMagicLinkVerifyUrl } from "./mailpit";

const SIGNED_IN_URL = /\/app\/(?<group1>home|onboarding)(?:[/?#]|$)/u;

/** Sign in through `/login` email magic-link and wait for `/app/home` or onboarding. */
export async function loginWithEmail(page: Page, email: string): Promise<void> {
  await page.goto("/login");
  await page.getByTestId("login-email-submit").click();
  await page.getByTestId("login-email").fill(email);

  const requestedAt = new Date();
  await page.getByTestId("login-email-send").click();
  // The "check your email" step confirms that the API accepted the address.
  await page.getByTestId("login-email-resend").waitFor();

  const verifyUrl = await waitForMagicLinkVerifyUrl(email, requestedAt);
  // The login page polls for a session and then navigates by itself, which aborts a link opened in
  // the same tab. People open the link from their mail app, so leave the login page first.
  await page.goto("about:blank");
  // The page after the link redirects before it finishes loading, and Playwright reports the "load"
  // it waits for by default as aborted. The URL check below is the real wait.
  await page.goto(verifyUrl, { waitUntil: "commit" });

  try {
    await page.waitForURL(SIGNED_IN_URL, { timeout: 60_000 });
  } catch (error) {
    throw new Error(
      `Email magic-link did not reach /app/home or /app/onboarding (last URL: ${page.url()}). ` +
        "Confirm Mailpit is running (`pnpm run start:mailpit`) and BONDERY_PRIVATE_EMAIL_HOST=127.0.0.1.",
      { cause: error },
    );
  }
}
