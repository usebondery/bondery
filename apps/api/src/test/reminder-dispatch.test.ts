/**
 * Important-date reminders end to end: the hourly sweep, a real pg-boss queue and worker, and the
 * sent log, against real Postgres. Only the SMTP send is replaced.
 *
 * Needs a migrated Postgres with `sql/functions.sql` applied. It runs in `test:reminders`.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, beforeEach, describe, it } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { YEARLESS_DATE_SENTINEL } from "@bondery/schemas";
import type { FastifyBaseLogger } from "fastify";
import { loadTestEnv } from "./load-test-env.js";

loadTestEnv();

const { prisma } = await import("@bondery/db");
const { replaceImportantDates } = await import("../domains/contacts/important-dates.js");
const { createContact } = await import("../domains/contacts/create-contact.js");
const { provisionNewUser } = await import("../lib/auth/provision-new-user.js");
const { fetchSyncTableRows } = await import("../lib/data/prisma-sync.js");
const { requireDatabaseUrl } = await import("../lib/data/database-url.js");
const { getBoss, startBoss, stopBoss } = await import("../lib/jobs/boss.js");
const { USER_REMINDER_QUEUE } = await import("../lib/jobs/reminder-jobs.js");
const { ensureJobQueues } = await import("../lib/jobs/schedules.js");
const transporter = await import("../lib/notifications/transporter.js");
const { listUpcomingReminders } = await import("../services/contacts/queries-important-dates.js");
const { registerReminderDigestJob } = await import(
  "../services/notifications/register-reminder-job.js"
);
const { runReminderSweep } = await import("../services/notifications/reminder-dispatch.js");

/** A leap year, so every month and day of the current year exists in it. */
const BIRTH_YEAR = 1992;
const DAY_MS = 86_400_000;
const WAIT_LIMIT_MS = 30_000;

const userIds: string[] = [];
let sent: { subject: string; text: string; to: string }[] = [];
let sendFailures = 0;
const logLines: { fields: Record<string, unknown>; level: string; message: string }[] = [];

const write =
  (level: string) =>
  (fields: Record<string, unknown> | string, message?: string): void => {
    logLines.push(
      typeof fields === "string"
        ? { fields: {}, level, message: fields }
        : { fields, level, message: message ?? "" },
    );
  };
const log = {
  debug: write("debug"),
  error: write("error"),
  info: write("info"),
  warn: write("warn"),
} as unknown as FastifyBaseLogger;

/** The users of these tests run in UTC, so their local day is the UTC day. */
function dayFromToday(offset: number): string {
  return new Date(Date.now() + offset * DAY_MS).toISOString().slice(0, 10);
}

const dated = (offset: number) => `${BIRTH_YEAR}-${dayFromToday(offset).slice(5)}`;
const yearless = (offset: number) => `${YEARLESS_DATE_SENTINEL}-${dayFromToday(offset).slice(5)}`;

function configureEmail(): void {
  process.env["BONDERY_PRIVATE_EMAIL_HOST"] = "127.0.0.1";
  process.env["BONDERY_PRIVATE_EMAIL_PORT"] = "1025";
  process.env["BONDERY_PRIVATE_EMAIL_USER"] = "user";
  process.env["BONDERY_PRIVATE_EMAIL_PASS"] = "secret";
  process.env["BONDERY_PRIVATE_EMAIL_ADDRESS"] = "robot@usebondery.com";
  process.env["BONDERY_PRIVATE_EMAIL_REPLY_TO"] = "team@usebondery.com";
}

async function newUser() {
  const id = randomUUID();
  const email = `reminder-${id}@example.test`;
  await prisma.user.create({ data: { email, id, name: "Reminder" } });
  userIds.push(id);
  await provisionNewUser({ email, name: "Reminder", userId: id });
  await prisma.userSettings.update({ data: { timezone: "UTC" }, where: { userId: id } });
  return { ctx: { user: { email, id } }, email, id };
}

type TestUser = Awaited<ReturnType<typeof newUser>>;

async function addContact(user: TestUser, firstName: string, date: string, daysBefore = 7) {
  const created = await createContact(user.ctx, { firstName, lastName: "Test" });
  const { personId } = created.data;
  await replaceImportantDates(user.ctx, personId, [
    { date, id: randomUUID(), notifyDaysBefore: daysBefore, type: "birthday" },
  ]);
  return personId;
}

async function makeDue(user: TestUser): Promise<void> {
  await prisma.$executeRaw`
    UPDATE user_settings SET next_reminder_at_utc = now() - interval '1 minute'
    WHERE user_id = ${user.id}::uuid
  `;
}

async function isDue(user: TestUser): Promise<boolean> {
  const [row] = await prisma.$queryRaw<{ due: boolean }[]>`
    SELECT next_reminder_at_utc <= now() AS due FROM user_settings WHERE user_id = ${user.id}::uuid
  `;
  return row?.due ?? false;
}

/** Waits until no reminder job is queued, waiting for a retry, or running. */
async function waitForJobs(): Promise<void> {
  const deadline = Date.now() + WAIT_LIMIT_MS;
  for (;;) {
    const [row] = await prisma.$queryRaw<{ open: number }[]>`
      SELECT count(*)::int AS open FROM pgboss.job
      WHERE name = ${USER_REMINDER_QUEUE} AND state IN ('created', 'retry', 'active')
    `;
    if (row?.open === 0) {
      return;
    }
    assert.ok(Date.now() < deadline, "reminder jobs did not finish");
    await sleep(100);
  }
}

async function sweepAndWait(...users: TestUser[]) {
  for (const user of users) {
    await makeDue(user);
  }
  const result = await runReminderSweep(log);
  await waitForJobs();
  return result;
}

const mailTo = (user: TestUser) => sent.filter((mail) => mail.to === user.email);
const sentRows = (user: TestUser) =>
  prisma.reminderSentOccurrence.findMany({ where: { userId: user.id } });

describe("important-date reminders", () => {
  before(async () => {
    configureEmail();
    await startBoss(requireDatabaseUrl());
    await ensureJobQueues({ isCarddavEnabled: false });
    await getBoss().deleteAllJobs(USER_REMINDER_QUEUE);
    // Real retries without the backoff of minutes.
    await getBoss().updateQueue(USER_REMINDER_QUEUE, { retryBackoff: false, retryDelay: 0 });
    await registerReminderDigestJob(log);
  });

  beforeEach(async () => {
    configureEmail();
    sent = [];
    sendFailures = 0;
    logLines.length = 0;
    transporter.setSendRenderedEmailOverrideForTests(async (options) => {
      if (sendFailures > 0) {
        sendFailures -= 1;
        throw new Error("smtp down");
      }
      sent.push(options);
    });
  });

  after(async () => {
    await stopBoss();
    transporter.resetEmailTransporterForTests();
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
  });

  it("sends a dated and a year-less birthday once, even when the sweep runs twice", async () => {
    const user = await newUser();
    await addContact(user, "Dated", dated(3));
    await addContact(user, "Yearless", yearless(5));

    await sweepAndWait(user);
    await sweepAndWait(user);

    assert.equal(mailTo(user).length, 1);
    assert.ok(mailTo(user)[0]?.text.includes("Dated Test"));
    assert.ok(mailTo(user)[0]?.text.includes("Yearless Test"));
    assert.deepEqual(
      (await sentRows(user)).map((row) => row.occurrenceDate.toISOString().slice(0, 10)).sort(),
      [dayFromToday(3), dayFromToday(5)],
    );
    assert.equal(await isDue(user), false);
  });

  it("does not send an occurrence again after the date list is replaced", async () => {
    const user = await newUser();
    const personId = await addContact(user, "Replaced", dated(2));
    await sweepAndWait(user);

    await replaceImportantDates(user.ctx, personId, [
      { date: dated(2), id: randomUUID(), note: "edited", notifyDaysBefore: 3, type: "birthday" },
    ]);
    await sweepAndWait(user);

    assert.equal(mailTo(user).length, 1);
  });

  it("logs nothing for a failed send and retries it", async () => {
    const user = await newUser();
    await addContact(user, "Retry", dated(1));
    sendFailures = 1;

    await sweepAndWait(user);

    assert.equal(mailTo(user).length, 1);
    assert.equal((await sentRows(user)).length, 1);
    assert.ok(logLines.some((line) => line.message.includes("it will be retried")));
  });

  it("raises an error when due reminders exist and nothing is sent", async () => {
    const user = await newUser();
    await addContact(user, "Down", dated(1));
    await runReminderSweep(log);
    await waitForJobs();
    logLines.length = 0;
    sendFailures = Number.POSITIVE_INFINITY;

    await sweepAndWait(user);
    await runReminderSweep(log);

    assert.equal((await sentRows(user)).length, 0);
    assert.ok(
      logLines.some((line) => line.level === "error" && line.message.includes("no retry left")),
    );
    assert.ok(
      logLines.some((line) => line.level === "error" && line.message.includes("no email was sent")),
    );

    // The next day's sweep picks the reminder up while the event is ahead.
    sendFailures = 0;
    await getBoss().deleteAllJobs(USER_REMINDER_QUEUE);
    await sweepAndWait(user);
    assert.equal(mailTo(user).length, 1);
  });

  it("advances a due user without reminders", async () => {
    const without = await newUser();
    const withReminder = await newUser();
    await addContact(withReminder, "Someone", dated(1));

    const result = await sweepAndWait(without, withReminder);

    assert.ok(result.due >= 2);
    assert.equal(mailTo(without).length, 0);
    assert.equal(await isDue(without), false);
    assert.equal(await isDue(withReminder), false);
  });

  it("sends a date added late inside its window", async () => {
    const user = await newUser();
    await addContact(user, "First", dated(6));
    await sweepAndWait(user);

    await addContact(user, "Late", dated(1));
    await sweepAndWait(user);

    assert.equal(mailTo(user).length, 2);
    assert.ok(mailTo(user)[1]?.text.includes("Late Test"));
    assert.ok(!mailTo(user)[1]?.text.includes("First Test"));
  });

  it("sends the event of today, and neither past nor far events", async () => {
    const user = await newUser();
    await addContact(user, "Today", dated(0), 1);
    await addContact(user, "Past", dated(-1));
    await addContact(user, "Far", dated(8), 7);

    await sweepAndWait(user);

    const text = mailTo(user)[0]?.text ?? "";
    assert.ok(text.includes("Today Test"));
    assert.ok(!text.includes("Past Test"));
    assert.ok(!text.includes("Far Test"));
    assert.equal((await sentRows(user)).length, 1);
  });

  it("keeps each user's dates and sent log apart", async () => {
    const alice = await newUser();
    const bob = await newUser();
    await addContact(alice, "AliceFriend", dated(2));
    await addContact(bob, "BobFriend", dated(2));

    await sweepAndWait(alice, bob);

    assert.ok(mailTo(alice)[0]?.text.includes("AliceFriend"));
    assert.ok(!mailTo(alice)[0]?.text.includes("BobFriend"));
    assert.ok(mailTo(bob)[0]?.text.includes("BobFriend"));
    assert.ok(!mailTo(bob)[0]?.text.includes("AliceFriend"));
    const upcoming = await listUpcomingReminders(alice.ctx);
    assert.deepEqual(
      upcoming.reminders.map((reminder) => reminder.person.firstName),
      ["AliceFriend"],
    );
  });

  it("queues nothing and advances users when SMTP is not configured", async () => {
    const user = await newUser();
    await addContact(user, "NoSmtp", dated(1));
    delete process.env["BONDERY_PRIVATE_EMAIL_HOST"];

    const result = await sweepAndWait(user);

    assert.equal(result.enqueued, 0);
    assert.equal(await isDue(user), false);
    assert.equal((await sentRows(user)).length, 0);
    assert.ok(logLines.some((line) => line.message.includes("SMTP is not configured")));
  });

  it("lists upcoming dates by next occurrence, with notifyOn computed at read time", async () => {
    const user = await newUser();
    await addContact(user, "NextWeek", dated(7), 3);
    await addContact(user, "Sooner", yearless(2), 1);
    await addContact(user, "Passed", dated(-2));

    const listed = await listUpcomingReminders(user.ctx);
    assert.deepEqual(
      listed.reminders.map((reminder) => [
        reminder.person.firstName,
        reminder.occurrenceDate,
        reminder.importantDate.notifyOn,
        reminder.notificationSent,
      ]),
      [
        ["Sooner", dayFromToday(2), dayFromToday(1), false],
        ["NextWeek", dayFromToday(7), dayFromToday(4), false],
      ],
    );

    await addContact(user, "Now", dated(1));
    await sweepAndWait(user);
    const relisted = await listUpcomingReminders(user.ctx);
    assert.equal(relisted.reminders[0]?.person.firstName, "Now");
    assert.equal(relisted.reminders[0]?.notificationSent, true);
    assert.equal(relisted.reminders[1]?.notificationSent, false);

    const syncRows = await fetchSyncTableRows(prisma, user.id, "people_important_dates");
    assert.ok(syncRows.length > 0);
    assert.ok(syncRows.every((row) => !("notify_on" in row)));
  });
});
