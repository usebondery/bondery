import { expect, test } from "@playwright/test";

const LOGIN_PATH = /\/login/u;
const ERROR_QUERY = /error=/u;

test.describe("unauthenticated login", () => {
  test("renders /login with GitHub button on desktop", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByTestId("login-github")).toBeVisible();
    await expect(page.getByTestId("login-email-submit")).toBeVisible();
    const githubBox = await page.getByTestId("login-github").boundingBox();
    const emailSubmitBox = await page.getByTestId("login-email-submit").boundingBox();
    expect(githubBox).not.toBeNull();
    expect(emailSubmitBox).not.toBeNull();
    expect(emailSubmitBox?.y ?? 0).toBeGreaterThan(githubBox?.y ?? 0);
    await expect(page.getByTestId("login-email")).toBeHidden();
  });

  test("opens the email field after continue with email", async ({ page }) => {
    await page.goto("/login");
    const emailSubmit = page.getByTestId("login-email-submit");
    await expect(emailSubmit).toBeEnabled();
    await emailSubmit.click();
    await expect(page.getByRole("textbox", { name: "Email" })).toBeVisible();
  });

  test("renders GitHub login on a small viewport", async ({ page }) => {
    await page.setViewportSize({ height: 667, width: 375 });
    await page.goto("/login");
    await expect(page.getByTestId("login-github")).toBeVisible();
  });

  test("says goodbye after a deleted account and leads back to login", async ({ page }) => {
    await page.goto("/goodbye");
    await expect(page.getByRole("heading", { name: "Your account is deleted" })).toBeVisible();
    await page.getByTestId("goodbye-login").click();
    await expect(page).toHaveURL(LOGIN_PATH);
  });

  test("blocks /app without session", async ({ page }) => {
    await page.goto("/app/home");
    await expect(page).toHaveURL(LOGIN_PATH);
  });

  test("shows a notification for ?error=oauth", async ({ page }) => {
    await page.goto("/login?error=oauth");
    await expect(page.getByRole("heading", { name: "Welcome" })).toBeVisible();
    await expect(page.getByTestId("login-github")).toBeVisible();
    await expect(
      page.getByText("Couldn’t complete sign-in. Try again with email, GitHub, or LinkedIn."),
    ).toBeVisible();
  });

  test("shows a notification for ?error=internal_server_error", async ({ page }) => {
    await page.goto("/login?error=internal_server_error");
    await expect(page.getByRole("heading", { name: "Welcome" })).toBeVisible();
    await expect(page.getByTestId("login-github")).toBeVisible();
    await expect(
      page.getByText("Something went wrong on our end. Please try again."),
    ).toBeVisible();
  });

  test("shows its own step for an invalid magic-link error", async ({ page }) => {
    await page.goto("/login?error=INVALID_TOKEN");
    const heading = page.getByRole("heading", { name: "This sign-in link isn’t valid" });
    await expect(heading).toBeVisible();
    await expect(page.getByTestId("login-github")).toHaveCount(0);

    // The error leaves the address bar, so a reload shows the sign-in methods.
    await expect(page).not.toHaveURL(ERROR_QUERY);
    await page.reload();
    await expect(page.getByRole("heading", { name: "Welcome" })).toBeVisible();
  });

  test("requests a new link from the invalid link step", async ({ page }) => {
    await page.goto("/login?error=INVALID_TOKEN");
    await page.getByTestId("login-email-request-new").click();
    await expect(page.getByTestId("login-email")).toBeFocused();
  });

  test("changes the drawing in step with the email step", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByTestId("letter-art")).toHaveCount(0);

    await page.getByTestId("login-email-submit").click();
    await expect(page.getByTestId("letter-art")).not.toHaveAttribute("data-open");
    await expect(page.getByTestId("login-email")).toBeFocused();

    await page.getByTestId("login-email-back").click();
    await expect(page.getByTestId("letter-art")).toHaveCount(0);
  });

  test("goes back from the email step to the sign-in methods", async ({ page }) => {
    await page.goto("/login");
    await page.getByTestId("login-email-submit").click();
    await expect(page.getByRole("heading", { name: "What’s your email?" })).toBeVisible();
    await page.getByTestId("login-email-back").click();
    await expect(page.getByRole("heading", { name: "Welcome" })).toBeFocused();
  });
});
