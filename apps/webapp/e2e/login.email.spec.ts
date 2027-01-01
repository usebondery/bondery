import { setTimeout as delay } from "node:timers/promises";
import { expect, test } from "@playwright/test";
import { completeOnboardingIfNeeded } from "./complete-onboarding";
import { loginWithEmail } from "./email-login";

const APP_HOME_URL = /\/app\/home(?:[/?#]|$)/u;
const GOODBYE_URL = /\/goodbye(?:[/?#]|$)/u;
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

test("a deleted account ends on the goodbye page, also when a request gets a 401 meanwhile", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.clock.install();
  await loginWithEmail(page, `e2e-${crypto.randomUUID()}@example.test`);
  await completeOnboardingIfNeeded(page);
  await page.goto("/app/settings/profile");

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
  await page.getByRole("dialog").getByRole("button", { name: "Yes, delete my account" }).click();

  await page.waitForURL(GOODBYE_URL, { timeout: 60_000 });
  await expect(page.getByRole("heading", { name: "Your account is deleted" })).toBeVisible();
});
