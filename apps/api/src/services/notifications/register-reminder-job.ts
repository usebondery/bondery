import type { FastifyBaseLogger } from "fastify";
import { getBoss } from "../../lib/jobs/boss.js";
import {
  HOURLY_REMINDER_QUEUE,
  USER_REMINDER_QUEUE,
  type UserReminderPayload,
} from "../../lib/jobs/reminder-jobs.js";
import {
  recordReminderOutcome,
  runReminderSweep,
  runUserReminderDigest,
} from "./reminder-dispatch.js";

/** Matches the SMTP connection pool of the transporter. */
const USER_REMINDER_CONCURRENCY = 3;

/** `includeMetadata` gives the handler the retry count. */
const USER_REMINDER_WORK_OPTIONS = {
  includeMetadata: true,
  localConcurrency: USER_REMINDER_CONCURRENCY,
} as const;

export async function registerReminderDigestJob(log: FastifyBaseLogger): Promise<void> {
  const boss = getBoss();

  await boss.work(HOURLY_REMINDER_QUEUE, async () => {
    await runReminderSweep(log);
  });

  await boss.work<UserReminderPayload, void, typeof USER_REMINDER_WORK_OPTIONS>(
    USER_REMINDER_QUEUE,
    USER_REMINDER_WORK_OPTIONS,
    async (jobs) => {
      for (const job of jobs) {
        const { userId } = job.data;
        try {
          recordReminderOutcome(await runUserReminderDigest(userId, log));
        } catch (error) {
          recordReminderOutcome("failed");
          const context = { attempt: job.retryCount + 1, err: error, userId };
          if (job.retryCount >= job.retryLimit) {
            log.error(context, "reminders: digest failed, no retry left today");
          } else {
            log.warn(context, "reminders: digest failed, it will be retried");
          }
          throw error;
        }
      }
    },
  );
}
