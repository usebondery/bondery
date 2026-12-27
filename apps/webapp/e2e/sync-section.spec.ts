import { expect, type Page, test } from "@playwright/test";
import {
  clearBridgeDevices,
  type SyncSeedScenario,
  seedBridgeDevices,
} from "./seed-bridge-devices";

const SETTINGS = "/app/settings";
const LINKEDIN_BUTTON = /LinkedIn/u;
const SYNC_HASH = /\/app\/settings#sync$/u;

async function openSync(page: Page, scenario: SyncSeedScenario) {
  await seedBridgeDevices(scenario);
  await page.goto(`${SETTINGS}#sync`);
  await expect(page.getByTestId("sync-section")).toBeVisible();
}

test.describe("settings sync section", () => {
  test.afterAll(async () => {
    await clearBridgeDevices();
  });

  test("shows the empty state when no computer is signed in", async ({ page }) => {
    await openSync(page, "empty");
    await expect(page.getByTestId("sync-empty")).toBeVisible();
    await expect(page.getByTestId("sync-unavailable")).toHaveText(
      "Bondery Bridge isn't available to download yet.",
    );
    await expect(page.getByTestId("sync-device")).toHaveCount(0);
    await expect(page.getByTestId("sync-server-address")).toBeVisible();
    await expect(page.locator("#apps")).not.toContainText("Bondery Bridge");

    const order = await page.locator("#data-management").innerHTML();
    const syncAt = order.indexOf('id="sync"');
    const importAt = order.indexOf('id="import"');
    const exportAt = order.indexOf('id="export"');
    expect(syncAt).toBeGreaterThan(-1);
    expect(syncAt).toBeLessThan(importAt);
    expect(importAt).toBeLessThan(exportAt);

    await page.locator("#import").getByRole("button", { name: LINKEDIN_BUTTON }).click();
    await page.getByRole("link", { name: "Get Bondery Bridge" }).click();
    await expect(page).toHaveURL(SYNC_HASH);
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("shows one working computer", async ({ page }) => {
    await openSync(page, "ok");
    const device = page.getByTestId("sync-device");
    await expect(device).toHaveAttribute("data-name", "Oak Desk");
    await expect(page.getByTestId("sync-badge")).toHaveText("Working");
    await expect(page.getByTestId("sync-summary")).toContainText("Oak Desk");
    await expect(device).toContainText("Last sync");
    await expect(device).toContainText("Next sync");
    await expect(device).toContainText("Casey Quinn");
  });

  test("shows a computer that needs a LinkedIn sign-in", async ({ page }) => {
    await openSync(page, "sign-in");
    await expect(page.getByTestId("sync-device")).toHaveAttribute("data-name", "Pine Laptop");
    await expect(page.getByTestId("sync-badge")).toHaveText("Needs LinkedIn sign-in");
  });

  test("shows a computer that has not been seen", async ({ page }) => {
    await openSync(page, "stale");
    await expect(page.getByTestId("sync-device")).toHaveAttribute("data-name", "Elm Tower");
    await expect(page.getByTestId("sync-badge")).toContainText("Not seen since");
  });

  test("shows a computer that needs an update", async ({ page }) => {
    await openSync(page, "update");
    await expect(page.getByTestId("sync-device")).toHaveAttribute("data-name", "Ash Mini");
    await expect(page.getByTestId("sync-badge")).toHaveText("Update needed");
    await expect(page.getByTestId("sync-version")).toContainText("0.0.1");
  });
});

test.describe("sync history and sign-out", () => {
  test.afterAll(async () => {
    await clearBridgeDevices();
  });

  test("pages sync history", async ({ page }) => {
    await openSync(page, "history");
    await page.getByTestId("sync-device-menu").click();
    await page.getByRole("menuitem", { name: "Sync history" }).click();
    await expect(page.getByTestId("sync-history-row")).toHaveCount(20);
    await expect(page.getByTestId("sync-history")).not.toContainText("4242");
    await page.getByTestId("sync-history-more").click();
    await expect(page.getByTestId("sync-history-row")).toHaveCount(21);
    await expect(page.getByTestId("sync-history")).toContainText("4242");
  });

  test("asks before signing a computer out", async ({ page }) => {
    await openSync(page, "sign-out");
    await page.getByTestId("sync-device-menu").click();
    await page.getByRole("menuitem", { name: "Sign out this computer" }).click();
    await expect(page.getByText("Sign out Birch Air?")).toBeVisible();
    await expect(page.getByTestId("sync-sign-out-confirm")).toBeVisible();
    await page.getByRole("button", { exact: true, name: "Sign out" }).click();
    await expect(page.getByText("Signed out Birch Air.")).toBeVisible();
    await expect(page.getByTestId("sync-badge")).toHaveText("Signed out");
  });
});
