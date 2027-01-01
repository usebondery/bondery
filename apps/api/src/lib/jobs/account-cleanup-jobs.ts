/** Work that stays after an account is deleted from the database (docs/adr/0050). */
import type { PrismaClient } from "@bondery/db";
import type { SupportedLocale } from "@bondery/schemas/locale/supported-locale";
import { fromPrisma } from "pg-boss";
import { getBoss } from "./boss.js";

const ACCOUNT_CLEANUP_QUEUE = "account-deletion-cleanup";

/**
 * Retries after about 1, 2, 4 minutes and so on, up to 6 hours apart, for about a day in total.
 * The job row can hold an email address, so it goes an hour after the job ends, also when it
 * failed for good. pg-boss keeps a finished job for 7 days by default.
 */
const ACCOUNT_CLEANUP_QUEUE_OPTIONS = {
  deleteAfterSeconds: 3600,
  retryBackoff: true,
  retryDelay: 60,
  retryDelayMax: 21_600,
  retryLimit: 12,
} as const;

/** One job per task, so that a mail server that is down does not hold back the other tasks. */
type AccountCleanupTask =
  | { kind: "cancel_subscription"; stripeSubscriptionId: string }
  | { kind: "delete_files"; userId: string }
  | { email: string; kind: "send_email"; language: SupportedLocale | null };

/** Pass `db` to commit the jobs together with the deletion. */
async function enqueueAccountCleanup(
  tasks: AccountCleanupTask[],
  db?: PrismaClient,
): Promise<void> {
  const boss = getBoss();
  for (const task of tasks) {
    await boss.send(ACCOUNT_CLEANUP_QUEUE, task, db ? { db: fromPrisma(db) } : {});
  }
}

export type { AccountCleanupTask };
export { ACCOUNT_CLEANUP_QUEUE, ACCOUNT_CLEANUP_QUEUE_OPTIONS, enqueueAccountCleanup };
