/**
 * Important-date reminders (docs/adr/0043). An hourly sweep queues one job per user whose send
 * hour passed. The job sends one digest of the occurrences that are due and not sent yet, and
 * records them after the send.
 */
import { prisma } from "@bondery/db";
import {
  formatCalendarDateInTimeZone,
  getReminderWindow,
  isReminderDue,
} from "@bondery/helpers/date";
import type { ImportantDateType, ReminderDigestItem } from "@bondery/schemas";
import type { FastifyBaseLogger } from "fastify";
import { getBoss } from "../../lib/jobs/boss.js";
import { USER_REMINDER_QUEUE, type UserReminderPayload } from "../../lib/jobs/reminder-jobs.js";
import { resolveEmailLocalesForUsers } from "../../lib/notifications/email-i18n.js";
import { isEmailConfigured } from "../../lib/notifications/transporter.js";
import { sendReminderDigestEmail } from "./reminder-digest.js";

const SWEEP_BATCH_SIZE = 500;
const DATE_PAGE_SIZE = 500;

interface SweepResult {
  due: number;
  enqueued: number;
  failed: number;
}

interface ReminderOutcomes {
  failed: number;
  sent: number;
  skipped: number;
}

type UserReminderResult = "sent" | "skipped";

/** Job outcomes of this process since the last sweep. */
let outcomes: ReminderOutcomes = { failed: 0, sent: 0, skipped: 0 };

function recordReminderOutcome(outcome: keyof ReminderOutcomes): void {
  outcomes[outcome] += 1;
}

/** Logs what the jobs did since the last sweep, and raises an error when due mail all failed. */
function reportReminderOutcomes(log: FastifyBaseLogger): void {
  const { failed, sent, skipped } = outcomes;
  outcomes = { failed: 0, sent: 0, skipped: 0 };
  log.info({ failed, sent, skipped }, "reminders: job outcomes since the last sweep");
  if (failed > 0 && sent === 0) {
    log.error({ failed }, "reminders: users had due reminders and no email was sent");
  }
}

function occurrenceKey(personId: string, type: string, occurrenceDate: string): string {
  return `${personId}|${type}|${occurrenceDate}`;
}

async function advanceSchedules(userIds: string[]): Promise<void> {
  if (userIds.length === 0) {
    return;
  }
  await prisma.$executeRaw`
    UPDATE user_settings us
    SET next_reminder_at_utc = compute_next_reminder_at_utc(
      us.timezone,
      us.reminder_send_hour,
      now()
    )
    WHERE us.user_id = ANY(${userIds}::uuid[])
      AND us.next_reminder_at_utc <= now()
  `;
}

/**
 * Queues one job for every due user, then moves their schedule to the next send hour. The order
 * matters: a crash between the two leaves the user due, so the next sweep queues them again. A user
 * whose job could not be queued also stays due.
 */
async function runReminderSweep(
  log: FastifyBaseLogger,
  now: Date = new Date(),
): Promise<SweepResult> {
  reportReminderOutcomes(log);

  const canSend = isEmailConfigured();
  const result: SweepResult = { due: 0, enqueued: 0, failed: 0 };
  let cursor: string | null = null;

  for (;;) {
    const users: { timezone: string | null; user_id: string }[] = await prisma.$queryRaw`
      SELECT user_id, timezone
      FROM user_settings
      WHERE next_reminder_at_utc <= now()
        AND (${cursor}::uuid IS NULL OR user_id > ${cursor}::uuid)
      ORDER BY user_id
      LIMIT ${SWEEP_BATCH_SIZE}
    `;
    result.due += users.length;

    const handled: string[] = [];
    for (const { timezone, user_id: userId } of users) {
      // Without SMTP a job can only fail. Advance the user: the event is picked up on a later day.
      if (!canSend) {
        handled.push(userId);
        continue;
      }
      try {
        const payload: UserReminderPayload = { userId };
        const localDate = formatCalendarDateInTimeZone(now, timezone ?? "UTC");
        // `null` means a job for this user and day already exists.
        const jobId = await getBoss().send(USER_REMINDER_QUEUE, payload, {
          singletonKey: `${userId}:${localDate}`,
        });
        if (jobId) {
          result.enqueued += 1;
        }
        handled.push(userId);
      } catch (error) {
        result.failed += 1;
        log.error({ err: error, userId }, "reminders: enqueue failed");
      }
    }
    await advanceSchedules(handled);

    const last = users.at(-1);
    if (users.length < SWEEP_BATCH_SIZE || !last) {
      break;
    }
    cursor = last.user_id;
  }

  if (!canSend && result.due > 0) {
    log.warn({ due: result.due }, "reminders: SMTP is not configured, no reminder email is sent");
  }
  log.info({ ...result }, "reminders: sweep complete");
  return result;
}

/** Every due occurrence of one user, read page by page. */
async function loadDueReminders(userId: string, today: string): Promise<ReminderDigestItem[]> {
  const due: ReminderDigestItem[] = [];
  let cursor: string | null = null;

  for (;;) {
    const rows: {
      date: Date;
      id: string;
      note: string | null;
      notifyDaysBefore: number | null;
      person: { firstName: string; lastName: string | null };
      personId: string;
      type: string;
    }[] = await prisma.peopleImportantDate.findMany({
      orderBy: { id: "asc" },
      select: {
        date: true,
        id: true,
        note: true,
        notifyDaysBefore: true,
        person: { select: { firstName: true, lastName: true } },
        personId: true,
        type: true,
      },
      take: DATE_PAGE_SIZE,
      where: {
        notifyDaysBefore: { not: null },
        person: { userId },
        userId,
        ...(cursor ? { id: { gt: cursor } } : {}),
      },
    });

    for (const row of rows) {
      const notifyDaysBefore = row.notifyDaysBefore as ReminderDigestItem["notifyDaysBefore"];
      const date = row.date.toISOString().slice(0, 10);
      const window = getReminderWindow(date, notifyDaysBefore, today);
      if (!isReminderDue(window, today)) {
        continue;
      }
      due.push({
        date,
        daysRemaining: window.daysRemaining,
        note: row.note,
        notifyDaysBefore,
        notifyOn: window.notifyOn,
        occurrenceDate: window.occurrence,
        personId: row.personId,
        personName: [row.person.firstName, row.person.lastName].filter(Boolean).join(" ").trim(),
        type: row.type as ImportantDateType,
      });
    }

    const last = rows.at(-1);
    if (rows.length < DATE_PAGE_SIZE || !last) {
      return due;
    }
    cursor = last.id;
  }
}

async function withoutSent(
  userId: string,
  due: ReminderDigestItem[],
): Promise<ReminderDigestItem[]> {
  if (due.length === 0) {
    return due;
  }
  const sentRows = await prisma.reminderSentOccurrence.findMany({
    select: { occurrenceDate: true, personId: true, type: true },
    where: {
      occurrenceDate: {
        in: [...new Set(due.map((item) => item.occurrenceDate))].map((day) => new Date(day)),
      },
      userId,
    },
  });
  const sent = new Set(
    sentRows.map((row) =>
      occurrenceKey(row.personId, row.type, row.occurrenceDate.toISOString().slice(0, 10)),
    ),
  );
  return due.filter(
    (item) => !sent.has(occurrenceKey(item.personId, item.type, item.occurrenceDate)),
  );
}

/**
 * Sends one user's digest. "Today" is the user's local date at run time, so a late retry never
 * announces a past event. Throws when the send fails, and records nothing then.
 */
async function runUserReminderDigest(
  userId: string,
  log: FastifyBaseLogger,
  now: Date = new Date(),
): Promise<UserReminderResult> {
  if (!isEmailConfigured()) {
    log.warn({ userId }, "reminders: SMTP is not configured, digest skipped");
    return "skipped";
  }

  const settings = await prisma.userSettings.findUnique({
    select: { timezone: true, user: { select: { email: true } } },
    where: { userId },
  });
  if (!settings) {
    return "skipped";
  }

  const timezone = settings.timezone ?? "UTC";
  const today = formatCalendarDateInTimeZone(now, timezone);
  const reminders = await withoutSent(userId, await loadDueReminders(userId, today));
  if (reminders.length === 0) {
    return "skipped";
  }
  reminders.sort(
    (left, right) =>
      left.occurrenceDate.localeCompare(right.occurrenceDate) ||
      left.personId.localeCompare(right.personId),
  );

  const formats = await resolveEmailLocalesForUsers([userId]);
  const format = formats.get(userId);
  if (!format) {
    throw new Error("Email format context is missing for the user");
  }
  await sendReminderDigestEmail(
    { email: settings.user.email, reminders, targetDate: today, timezone, userId },
    format,
  );

  await prisma.reminderSentOccurrence.createMany({
    data: reminders.map((item) => ({
      occurrenceDate: new Date(item.occurrenceDate),
      personId: item.personId,
      type: item.type,
      userId,
    })),
    skipDuplicates: true,
  });
  log.info({ reminders: reminders.length, userId }, "reminders: digest sent");
  return "sent";
}

export type { ReminderOutcomes, SweepResult, UserReminderResult };
export { recordReminderOutcome, runReminderSweep, runUserReminderDigest };
