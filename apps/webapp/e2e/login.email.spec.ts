import { setTimeout as delay } from "node:timers/promises";
import { expect, test } from "@playwright/test";
import { completeOnboardingIfNeeded } from "./complete-onboarding";
import { loginWithEmail } from "./email-login";
import { waitForMagicLinkVerifyUrl } from "./mailpit";

const APP_HOME_URL = /\/app\/home(?:[/?#]|$)/u;
const GOODBYE_URL = /\/goodbye(?:[/?#]|$)/u;
const GITHUB = /github/iu;
const LOGIN_PATH = /\/login/u;
const SIGN_OUT_I = /sign out/iu;

const HOME = "/app/home";
const SETTINGS = "/app/settings";

test("email magic-link login then logout", async ({ page }) => {
  test.setTimeout(120_000);
  const email = `e2e-${crypto.randomUUID()}@example.test`;

  await loginWithEmail(page, email);
  await completeOnboardingIfNeeded(page);
  await expect(page).toHaveURL(APP_HOME_URL);

  await page.goto(SETTINGS);
  await expect(page).not.toHaveURL(LOGIN_PATH);

  await page.getByRole("button", { name: SIGN_OUT_I }).click();
  await page.waitForURL(LOGIN_PATH, { timeout: 60_000 });

  await page.goto(HOME);
  await expect(page).toHaveURL(LOGIN_PATH);
});

test("a deleted account ends on the goodbye page, also when another request is refused first", async ({
  page,
}) => {
  test.setTimeout(240_000);
  const email = `e2e-${crypto.randomUUID()}@example.test`;
  await page.clock.install();
  await loginWithEmail(page, email);
  await completeOnboardingIfNeeded(page);
  await page.goto("/app/settings/profile");
  const signedIn = await page.context().cookies();

  // The server removes the user before it answers. Hold the answer until another request of the
  // page has been refused, as happens when the person comes back from the mail app.
  await page.route("**/api/me", async (route) => {
    if (route.request().method() !== "DELETE") {
      await route.continue();
      return;
    }
    const response = await route.fetch();
    const refused = page.waitForResponse((other) => other.status() === 401);
    await page.clock.fastForward("02:00");
    await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));
    await refused;
    // Time for a wrong redirect to start, so that the test fails when it does.
    await delay(2000);
    await route.fulfill({ response });
  });

  await page.getByRole("button", { name: "Delete my account" }).click();

  // "Confirm it's you" comes first. The link in the email opens Settings with the dialog.
  const requestedAt = new Date();
  await page.getByRole("button", { name: "Email me a link" }).click();
  const confirmUrl = await waitForMagicLinkVerifyUrl(email, requestedAt);
  await page.goto("about:blank");
  await page.goto(confirmUrl, { waitUntil: "commit" });
  await page.getByRole("dialog").getByRole("button", { name: "Yes, delete my account" }).click();

  await page.waitForURL(GOODBYE_URL, { timeout: 60_000 });
  await expect(page.getByRole("heading", { name: "Your account is deleted" })).toBeVisible();

  await page.getByTestId("goodbye-login").click();
  await expect(page).toHaveURL(LOGIN_PATH);

  // Another device of the same person still has its session cookie.
  await page.context().addCookies(signedIn);
  await page.goto(HOME);
  await expect(page).toHaveURL(GOODBYE_URL);
  await page.getByTestId("goodbye-login").click();
  await expect(page).toHaveURL(LOGIN_PATH);
  await expect(page.getByRole("button", { name: GITHUB })).toBeVisible();
});
