import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { render } from "@react-email/render";
import { createElement } from "react";
import { previewReminderDigestItems } from "#fixtures/default-copy.js";
import FeedbackEmail from "#templates/internal/FeedbackEmail.js";
import ReminderDigestEmail from "#templates/notifications/ReminderDigestEmail.js";
import ShareContactEmail from "#templates/notifications/ShareContactEmail.js";

/** `String.replace` expands these patterns when the value is a plain string. */
const NAME = "Ann $$ $1";

describe("user text in email copy", () => {
  it("keeps the sender name and the date label of a shared contact", async () => {
    const label = "Day $$ $1";
    const html = await render(
      createElement(ShareContactEmail, {
        importantDates: [{ date: "March 15", label, type: "birthday" }],
        senderName: NAME,
      }),
    );
    assert.ok(html.includes(NAME));
    assert.ok(html.includes(label));
    assert.equal(html.includes("Ann $ $1"), false);
  });

  it("keeps the person name in the preview of a reminder digest", async () => {
    const [first] = previewReminderDigestItems;
    assert.ok(first);
    const html = await render(
      createElement(ReminderDigestEmail, { reminders: [{ ...first, personName: NAME }] }),
    );
    assert.equal(html.includes("Ann $ $1"), false);
  });

  it("keeps the sender address of a feedback email", async () => {
    const html = await render(createElement(FeedbackEmail, { userEmail: "a$$b@example.com" }));
    assert.equal(html.includes("a$b@example.com"), false);
  });
});
