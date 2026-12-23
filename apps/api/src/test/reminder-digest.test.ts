import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import type { ReminderDigestUser } from "@bondery/schemas";

import {
  type RenderedEmailOptions,
  resetEmailTransporterForTests,
  setSendRenderedEmailOverrideForTests,
} from "../lib/notifications/transporter.js";
import { loadTestEnv } from "./load-test-env.js";

const ISO_DATE_PATTERN = /2026-07-29/u;
const YEAR_2026_PATTERN = /2026/u;
const SMTP_DOWN_PATTERN = /smtp down/u;
const MESSAGE_ID_PATTERN = /^<reminders\.[0-9a-f]{64}@usebondery\.com>$/u;

loadTestEnv();

const { sendReminderDigestEmail } = await import("../services/notifications/reminder-digest.js");

const reminderUser: ReminderDigestUser = {
  email: "user@example.com",
  reminders: [
    {
      date: "1990-08-01",
      daysRemaining: 3,
      notifyDaysBefore: 3,
      notifyOn: "2026-07-29",
      occurrenceDate: "2026-08-01",
      personId: "00000000-0000-4000-8000-000000000002",
      personName: "Alex Example",
      type: "birthday",
    },
  ],
  targetDate: "2026-07-29",
  timezone: "UTC",
  userId: "00000000-0000-4000-8000-000000000001",
};

const format = {
  dateFormat: "locale" as const,
  locale: "en" as const,
  timeFormat: "24h" as const,
  timeZone: "UTC",
};

describe("sendReminderDigestEmail", () => {
  let sent: RenderedEmailOptions[] = [];

  beforeEach(() => {
    process.env["BONDERY_PRIVATE_EMAIL_HOST"] = "smtp.example.com";
    process.env["BONDERY_PRIVATE_EMAIL_PORT"] = "587";
    process.env["BONDERY_PRIVATE_EMAIL_USER"] = "user";
    process.env["BONDERY_PRIVATE_EMAIL_PASS"] = "secret";
    process.env["BONDERY_PRIVATE_EMAIL_ADDRESS"] = "robot@usebondery.com";
    process.env["BONDERY_PRIVATE_EMAIL_REPLY_TO"] = "team@usebondery.com";
    sent = [];
    setSendRenderedEmailOverrideForTests(async (options) => {
      sent.push(options);
    });
  });

  afterEach(() => {
    resetEmailTransporterForTests();
  });

  it("formats the date in the subject and counts days to the occurrence", async () => {
    await sendReminderDigestEmail(reminderUser, { ...format, locale: "de" });

    assert.doesNotMatch(sent[0]?.subject ?? "", ISO_DATE_PATTERN);
    assert.match(sent[0]?.subject ?? "", YEAR_2026_PATTERN);

    await sendReminderDigestEmail(reminderUser, format);
    assert.ok(sent[1]?.text.includes("in 3 days"), sent[1]?.text);
  });

  it("says today and tomorrow, and uses the plural forms of the locale", async () => {
    const cases = [
      { daysRemaining: 0, expected: "Birthday: today,", locale: "en" },
      { daysRemaining: 1, expected: "Birthday: tomorrow,", locale: "en" },
      { daysRemaining: 0, expected: ": heute,", locale: "de" },
      { daysRemaining: 3, expected: ": za 3 dny,", locale: "cs" },
      { daysRemaining: 5, expected: ": za 5 dní,", locale: "cs" },
      { daysRemaining: 3, expected: ": через 3 дня,", locale: "ru" },
      { daysRemaining: 7, expected: ": через 7 дней,", locale: "ru" },
    ] as const;

    for (const { daysRemaining, expected, locale } of cases) {
      sent = [];
      await sendReminderDigestEmail(
        {
          ...reminderUser,
          reminders: reminderUser.reminders.map((item) => ({ ...item, daysRemaining })),
        },
        { ...format, locale },
      );

      assert.ok(sent[0]?.text.includes(expected), `${locale} ${daysRemaining}: ${sent[0]?.text}`);
    }
  });

  it("keeps one Message-ID for the same occurrences", async () => {
    await sendReminderDigestEmail(reminderUser, format);
    await sendReminderDigestEmail(reminderUser, format);
    await sendReminderDigestEmail(
      {
        ...reminderUser,
        reminders: reminderUser.reminders.map((item) => ({
          ...item,
          occurrenceDate: "2027-08-01",
        })),
      },
      format,
    );

    assert.match(sent[0]?.messageId ?? "", MESSAGE_ID_PATTERN);
    assert.equal(sent[0]?.messageId, sent[1]?.messageId);
    assert.notEqual(sent[0]?.messageId, sent[2]?.messageId);
  });

  it("throws when the send fails", async () => {
    setSendRenderedEmailOverrideForTests(async () => {
      throw new Error("smtp down");
    });

    await assert.rejects(sendReminderDigestEmail(reminderUser, format), SMTP_DOWN_PATTERN);
  });
});
