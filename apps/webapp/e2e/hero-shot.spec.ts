/**
 * Regenerates the marketing hero image `apps/website/public/images/hero-app-dashboard.png`, and
 * the phone screen of the root README, `packages/branding/scripts/readme/person-phone.png`.
 *
 * Signs in as a dedicated sample account through the local email magic link,
 * makes sure the account holds the Bondery sample dataset, then captures the
 * home dashboard (`/app/home`) at 1440x810 CSS px, 2x, dark theme -> 2880x1620. The phone screen
 * is a person page at 390x844 CSS px, 2x, dark theme -> 780x1688.
 *
 * ## Required services (already running; this does not start any of them)
 *
 * - Postgres, Redis, SeaweedFS (avatars), Mailpit (`pnpm run start:mailpit`)
 * - API + webapp (`pnpm run dev:webapp-api`), public URLs from
 *   `apps/api/.env.development.local` (BONDERY_PUBLIC_API_URL / BONDERY_PUBLIC_WEBAPP_URL)
 * - A Playwright Chromium (`pnpm run test:e2e:install -w webapp`, once per machine)
 *
 * `globalSetup` probes Mailpit, API, and webapp and fails with the start commands when
 * one is down.
 *
 * ## Command (from the repo root)
 *
 *   pnpm --filter webapp run hero-shot
 *   pnpm --filter webapp run hero-shot -g person-phone   (only the phone screen)
 *
 * Then run `pnpm --filter @bondery/branding run generate:readme-assets`, because the README shows
 * both on devices.
 *
 * ## Env
 *
 * None beyond the API env files the e2e config already loads. The sample account is
 * `hero-shot@example.com`; its sidebar name is set to "Alex". The phone screen uses
 * `readme-phone@example.com`.
 *
 * ## Data
 *
 * The account is seeded once: when it has no contacts, the spec uploads
 * `packages/tests/sample-data/bondery/bondery-sample-export.zip` to `POST /api/me/import`
 * (the same route as Settings -> Import -> Bondery JSON). A re-run finds contacts and skips
 * the import, so nothing is duplicated. To start over, delete the account's data in the app.
 *
 * Each PNG is written to `.temp/` first, its dimensions are asserted, and only then is it
 * copied over the asset. A failed run leaves the old image in place.
 */
import { copyFileSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, type Page, test } from "@playwright/test";
import { completeOnboardingIfNeeded } from "./complete-onboarding";
import { loginWithEmail } from "./email-login";
import { apiHeaders, ensureSampleData } from "./sample-account";
import { cleanForCapture, waitForSettledPage } from "./settled-page";

const APP_HOME_URL = /\/app\/home(?:[/?#]|$)/u;

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const outputPath = join(repoRoot, "apps/website/public/images/hero-app-dashboard.png");
const phoneOutputPath = join(repoRoot, "packages/branding/scripts/readme/person-phone.png");

const SAMPLE_EMAIL = "hero-shot@example.com";
const SAMPLE_FIRST_NAME = "Alex";
/** Has a photo and contact details, and no duplicate in the sample data. */
const PHONE_PERSON = "Katherine Johnson";
/** A separate account, so its photos are in the local storage. */
const PHONE_EMAIL = "readme-phone@example.com";
/** Space between the top bar and the photo of the person. */
const PHONE_PHOTO_TOP = 104;
const PHONE_VIEWPORT = { height: 844, width: 390 };

function note(message: string, detail?: unknown): void {
  const suffix = detail === undefined ? "" : ` ${String(detail)}`;
  process.stdout.write(`${message}${suffix}\n`);
}

function readPngSize(filePath: string): { height: number; width: number } {
  const header = readFileSync(filePath).subarray(0, 26);
  return { height: header.readUInt32BE(20), width: header.readUInt32BE(16) };
}

/** Dark theme is an account preference (SSR reads it), so set it on the account. */
async function preparePreferences(page: Page): Promise<void> {
  const settings = await page.request.patch("/api/me/settings", {
    data: { colorScheme: "dark" },
    headers: apiHeaders(),
  });
  expect(settings.ok(), `PATCH /api/me/settings -> HTTP ${settings.status()}`).toBe(true);

  // Hide the getting-started rail so the hero shows the dashboard widgets only.
  const dismiss = await page.request.patch("/api/me/settings/getting-started-dismiss", {
    headers: apiHeaders(),
  });
  if (!dismiss.ok()) {
    note(`hero-shot: getting-started dismiss returned HTTP ${dismiss.status()}`);
  }

  // Best effort: replace the email-derived sidebar name with a presentable one.
  try {
    const me = await page.request.get("/api/me/person");
    if (me.ok()) {
      const { contact } = (await me.json()) as { contact?: { firstName?: string; id: string } };
      if (contact && contact.firstName !== SAMPLE_FIRST_NAME) {
        const patch = await page.request.patch(`/api/contacts/${contact.id}`, {
          data: { firstName: SAMPLE_FIRST_NAME, lastName: null },
          headers: apiHeaders(),
        });
        if (!patch.ok()) {
          note(`hero-shot: could not set display name (HTTP ${patch.status()})`);
        }
      }
    }
  } catch (error) {
    note("hero-shot: could not set display name", error);
  }
}

async function waitForDashboard(page: Page, contacts: number): Promise<void> {
  await page.goto("/app/home");
  await expect(page).toHaveURL(APP_HOME_URL);
  await expect(page.locator("html")).toHaveAttribute("data-mantine-color-scheme", "dark");

  // Stat cards show the contact count once the stats query resolves.
  // biome-ignore lint/nursery/noPlaywrightNthMethods: several stat cards can show the same count
  await expect(page.getByText(String(contacts), { exact: true }).first()).toBeVisible({
    timeout: 60_000,
  });

  await waitForSettledPage(page);
}

/** Writes to `.temp/` first, so a picture of the wrong size never replaces the old one. */
async function capture(
  page: Page,
  target: string,
  expected: { height: number; width: number },
): Promise<void> {
  const name = basename(target);
  const stagingPath = join(repoRoot, ".temp", name);
  await cleanForCapture(page);
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
  });
  await page.mouse.move(0, 0);

  mkdirSync(dirname(stagingPath), { recursive: true });
  rmSync(stagingPath, { force: true });
  await page.screenshot({
    animations: "disabled",
    caret: "hide",
    omitBackground: false,
    path: stagingPath,
    type: "png",
  });

  const size = readPngSize(stagingPath);
  expect(size, `${name} size`).toEqual(expected);

  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(stagingPath, target);
  note(`hero-shot: wrote ${target} (${size.width}x${size.height})`);
}

test("export hero-app-dashboard.png", async ({ page }) => {
  await loginWithEmail(page, SAMPLE_EMAIL);
  await completeOnboardingIfNeeded(page);

  const contacts = await ensureSampleData(page);
  expect(contacts, "sample contacts").toBeGreaterThan(0);
  await preparePreferences(page);

  await waitForDashboard(page, contacts);
  await capture(page, outputPath, { height: 1620, width: 2880 });
});

test.describe("phone", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: PHONE_VIEWPORT });

  test("export person-phone.png", async ({ page }) => {
    await loginWithEmail(page, PHONE_EMAIL);
    await completeOnboardingIfNeeded(page);
    await ensureSampleData(page);
    await preparePreferences(page);

    const response = await page.request.get(
      `/api/contacts?limit=1&search=${encodeURIComponent(PHONE_PERSON)}`,
    );
    const { contacts } = (await response.json()) as { contacts: { id: string }[] };
    const [person] = contacts;
    if (!person) {
      throw new Error(`The sample account has no ${PHONE_PERSON} (HTTP ${response.status()})`);
    }

    await page.goto(`/app/person/${person.id}`);
    await expect(page.locator("html")).toHaveAttribute("data-mantine-color-scheme", "dark");
    const photo = page.locator('main [class*="PhotoUpload"] img');
    await expect(photo).toBeVisible();
    await waitForSettledPage(page);
    // A phone shows the scrollbar only while the page moves.
    await page.addStyleTag({
      content: ".mantine-ScrollArea-scrollbar { display: none !important; }",
    });
    // The suggestion cards above the person are out of view, so the person comes first.
    await photo.evaluate((image, top) => {
      const offset = image.getBoundingClientRect().top - top;
      image.closest(".mantine-ScrollArea-viewport")?.scrollBy({ top: offset });
    }, PHONE_PHOTO_TOP);
    await capture(page, phoneOutputPath, { height: 1688, width: 780 });
  });
});
