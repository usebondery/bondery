import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { describe, it } from "node:test";
import { render, toPlainText } from "react-email";
import { EMAIL_ICON_NAMES, EMAIL_IMAGES_PATH } from "#shared/chrome.js";
import AccountDeletedEmail from "#templates/account/AccountDeletedEmail.js";
import MagicLinkEmail from "#templates/account/MagicLinkEmail.js";
import WelcomeEmail from "#templates/account/WelcomeEmail.js";
import TrialEndingEmail from "#templates/billing/TrialEndingEmail.js";
import FeedbackEmail from "#templates/internal/FeedbackEmail.js";
import ReminderDigestEmail from "#templates/notifications/ReminderDigestEmail.js";
import ShareContactEmail from "#templates/notifications/ShareContactEmail.js";

const ORIGIN = "https://app.example.test";
const IMAGES_DIR = new URL(`../../../../apps/webapp/public${EMAIL_IMAGES_PATH}/`, import.meta.url);
const CENTERED_TITLE = /<h1 style="[^"]*text-align:center/u;

/** Every template renders with its preview data when a prop is missing. */
const templates = {
  "account-deleted": AccountDeletedEmail,
  feedback: FeedbackEmail,
  reminder: ReminderDigestEmail,
  "shared-contact": ShareContactEmail,
  "sign-in-link": MagicLinkEmail,
  "trial-ending": TrialEndingEmail,
  welcome: WelcomeEmail,
} as Record<(typeof EMAIL_ICON_NAMES)[number], typeof AccountDeletedEmail>;

describe("email images", () => {
  for (const name of EMAIL_ICON_NAMES) {
    it(`shows the ${name} icon above a centered title, with no SVG`, async () => {
      const html = await render(templates[name]({ imageOrigin: ORIGIN }));
      const icon = html.indexOf(`src="${ORIGIN}${EMAIL_IMAGES_PATH}/${name}.png"`);
      assert.ok(icon > html.indexOf(`src="${ORIGIN}${EMAIL_IMAGES_PATH}/logotype.png"`));
      assert.ok(icon < html.indexOf("<h1"));
      assert.match(html, CENTERED_TITLE);
      assert.ok(!html.includes("<svg"), "Gmail and Outlook remove SVG");
      assert.ok(!toPlainText(html).includes(".png"));
    });

    it(`has a file for ${name}`, () => {
      assert.ok(existsSync(new URL(`${name}.png`, IMAGES_DIR)));
    });
  }
});
