/** Queue names and options of the important-date reminder jobs (docs/adr/0043). */

/** Hourly sweep that finds users whose send hour passed. */
const HOURLY_REMINDER_QUEUE = "reminder-digest-hourly";
/** One digest per user and local date. */
const USER_REMINDER_QUEUE = "reminder-digest-user";

/**
 * One queued, retrying or active job per `singletonKey`. A failed send retries after about 5, 10,
 * 20, 40 and 80 minutes. When the retries run out, the next day's sweep tries again while the
 * event is still ahead.
 */
const USER_REMINDER_QUEUE_OPTIONS = {
  policy: "exclusive",
  retryBackoff: true,
  retryDelay: 300,
  retryLimit: 5,
} as const;

interface UserReminderPayload {
  userId: string;
}

export type { UserReminderPayload };
export { HOURLY_REMINDER_QUEUE, USER_REMINDER_QUEUE, USER_REMINDER_QUEUE_OPTIONS };
