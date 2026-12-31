import { expect, type Locator, type Page, test } from "@playwright/test";
import { apiHeaders } from "./sample-account";

const PEOPLE = "/app/people";
const PERSON_URL = /\/app\/person\/(?<id>[0-9a-f-]{36})/u;
const PHONE = { height: 844, width: 390 };
const NAME = "Ada Lovelace";

async function openForm(page: Page): Promise<Locator> {
  await page.goto(PEOPLE);
  const openers = page
    .getByRole("button", { exact: true, name: "Create person" })
    .filter({ visible: true });
  // biome-ignore lint/nursery/noPlaywrightNthMethods: an account without people shows a second button
  await openers.first().click();
  const form = page.getByRole("dialog", { name: "Create person" });
  await expect(form.getByLabel("Full name")).toBeFocused();
  return form;
}

async function paste(field: Locator, text: string): Promise<void> {
  await field.evaluate((element, value) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text", value);
    element.dispatchEvent(
      new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData }),
    );
  }, text);
}

async function deletePerson(page: Page): Promise<void> {
  const id = PERSON_URL.exec(page.url())?.groups?.["id"];
  const response = await page.request.delete(`/api/contacts/${id}`, { headers: apiHeaders() });
  expect(response.ok(), `DELETE contact -> HTTP ${response.status()}`).toBe(true);
}

test.describe("create person", () => {
  test("keeps the entries during the photo step and saves all of them", async ({ page }) => {
    await page.setViewportSize(PHONE);
    const form = await openForm(page);
    await form.getByLabel("Full name").fill(NAME);

    await form.getByRole("button", { name: "Add: Phone" }).click();
    const phone = form.getByLabel("Phone", { exact: true });
    await expect(phone).toBeFocused();
    await form.getByLabel("Full name").focus();
    await form.getByRole("button", { name: "Add: Phone" }).click();
    await expect(phone, "a second tap goes to the empty field").toBeFocused();
    await paste(phone, "+44 20 7946 0018");

    await form.getByRole("button", { name: "Add: Link" }).click();
    const link = form.getByLabel("Link", { exact: true });
    await expect(link).toBeFocused();
    await paste(link, "https://www.instagram.com/ada.lovelace/?igsh=1");
    await expect(link).toHaveValue("ada.lovelace");
    await expect(form.getByRole("button", { name: "Socials: Instagram" })).toBeVisible();

    await form.getByRole("button", { name: "Socials: Instagram" }).click();
    await page
      .getByRole("dialog", { name: "Socials" })
      .getByRole("button", { name: "WhatsApp" })
      .click();
    await expect(link).toHaveAttribute("type", "tel");
    await expect(link).toBeFocused();
    await paste(link, "https://www.instagram.com/ada.lovelace/");
    await expect(link).toHaveValue("ada.lovelace");
    await expect(link).toBeFocused();

    const photo = await page.screenshot();
    const chooser = page.waitForEvent("filechooser");
    await form.getByRole("button", { name: `Upload a photo of ${NAME}` }).click();
    await (await chooser).setFiles({ buffer: photo, mimeType: "image/png", name: "ada.png" });
    await page.getByRole("button", { name: "Use photo" }).click();

    await expect(form.getByLabel("Full name")).toHaveValue(NAME);
    await expect(link).toHaveValue("ada.lovelace");
    await expect(
      form.getByRole("button", { name: `Change photo of ${NAME}` }).locator("img"),
    ).toBeVisible();

    await form.getByRole("button", { name: `Change photo of ${NAME}` }).click();
    const photoSheet = page.getByRole("dialog", { exact: true, name: "Photo" });
    await photoSheet.getByRole("button", { name: "Adjust photo" }).click();
    await page.getByRole("button", { name: "Use photo" }).click();

    const created = page.waitForRequest(
      (request) => request.method() === "POST" && request.url().endsWith("/api/contacts"),
    );
    await form.getByRole("button", { exact: true, name: "Create" }).click();
    expect((await created).postDataJSON()).toMatchObject({
      firstName: "Ada",
      instagram: "ada.lovelace",
      lastName: "Lovelace",
      phones: [{ preferred: true, prefix: "+44", type: "mobile", value: "2079460018" }],
    });

    await page.waitForURL(PERSON_URL);
    await expect(
      page.getByRole("button", { name: `Change photo of ${NAME}` }).locator("img"),
    ).toBeVisible();
    await deletePerson(page);
  });

  test("shows an error for an incomplete email and ignores an empty field", async ({ page }) => {
    const form = await openForm(page);
    await form.getByLabel("Full name").fill(NAME);
    const submit = form.getByRole("button", { exact: true, name: "Create" });

    await form.getByRole("button", { name: "Add: Email" }).click();
    await expect(submit).toBeEnabled();
    const email = form.getByLabel("Email", { exact: true });
    await email.fill("ada@example");
    await email.press("Tab");
    await expect(email).toHaveAccessibleDescription("Please enter a valid email address");
    await expect(email).toHaveAttribute("aria-invalid", "true");
    await expect(submit).toBeDisabled();

    await form.getByRole("button", { name: "Delete: Email" }).click();
    await expect(submit).toBeEnabled();

    await form.getByRole("button", { name: "Add: Link" }).click();
    await form.getByRole("button", { name: "Socials: LinkedIn" }).click();
    await page.getByRole("menuitem", { name: "Instagram" }).click();
    await expect(form.getByLabel("Link", { exact: true })).toBeFocused();
    await form.getByRole("button", { name: "Add: Link" }).click();
    await expect(form.getByLabel("Link", { exact: true })).toHaveCount(1);
  });

  test("shows the camera on hover and swaps it for the drop circle", async ({ page }) => {
    const form = await openForm(page);
    const photo = form.getByRole("button", { name: "Upload new photo" });
    const camera = photo.locator(".photoButtonBadge");
    const dropCircle = photo.locator(".photoButtonOverlay");
    await expect(camera).toHaveCSS("opacity", "0");
    await expect(dropCircle, "mounted at rest, so it can fade").toHaveCSS("opacity", "0");

    await photo.hover();
    await expect(camera).toHaveCSS("opacity", "1");
    const box = await camera.boundingBox();
    const chooser = page.waitForEvent("filechooser");
    // Right edge of the camera, outside the circle of the photo.
    await camera.click({ position: { x: (box?.width ?? 0) - 2, y: (box?.height ?? 0) / 2 } });
    await chooser;

    const drag = (type: "dragleave" | "dragover") =>
      photo.evaluate((element, eventType) => {
        const dataTransfer = new DataTransfer();
        dataTransfer.items.add(new File(["x"], "ada.png", { type: "image/png" }));
        element.dispatchEvent(
          new DragEvent(eventType, { bubbles: true, cancelable: true, dataTransfer }),
        );
      }, type);
    await photo.hover();
    await drag("dragover");
    await expect(dropCircle).toHaveCSS("opacity", "1");
    await expect(camera).toHaveCSS("opacity", "0");
    await drag("dragleave");
    await expect(dropCircle).toHaveCSS("opacity", "0");
    await expect(camera).toHaveCSS("opacity", "1");
  });

  test("keeps the entries when the save fails", async ({ page }) => {
    const form = await openForm(page);
    await page.route("**/api/contacts", (route) =>
      route.request().method() === "POST" ? route.abort() : route.fallback(),
    );
    await form.getByLabel("Full name").fill(NAME);
    await form.getByRole("button", { exact: true, name: "Create" }).click();
    await expect(form.getByRole("alert")).toContainText(`Couldn't add ${NAME}`);
    await expect(form.getByLabel("Full name")).toHaveValue(NAME);
  });

  test("edits a saved phone number without losing the focus", async ({ page }) => {
    const response = await page.request.post("/api/contacts", {
      data: {
        firstName: "Ada",
        phones: [{ preferred: true, prefix: "+44", type: "mobile", value: "2079460018" }],
      },
      headers: apiHeaders(),
    });
    const { contact } = (await response.json()) as { contact: { id: string } };
    await page.goto(`/app/person/${contact.id}`);
    await page.getByRole("link", { exact: true, name: "Phone" }).hover();
    await page.getByRole("button", { name: "View all phones" }).click();

    const numbers = page.getByRole("dialog", { name: "Phones" }).getByLabel("Phone number");
    // biome-ignore lint/nursery/noPlaywrightNthMethods: the empty field for the next phone comes last
    const number = numbers.first();
    await number.click();
    await number.press("End");
    await number.press("Backspace");
    await number.press("Backspace");
    const saved = page.waitForRequest((request) => request.method() === "PATCH");
    await number.pressSequentially("99");
    await expect(number).toBeFocused();
    await number.press("Enter");
    expect((await saved).postDataJSON()).toMatchObject({
      phones: [{ prefix: "+44", value: "2079460099" }],
    });
    await deletePerson(page);
  });
});
