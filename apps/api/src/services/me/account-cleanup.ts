import type { FastifyBaseLogger } from "fastify";
import Stripe from "stripe";
import {
  ACCOUNT_CLEANUP_QUEUE,
  type AccountCleanupTask,
} from "../../lib/jobs/account-cleanup-jobs.js";
import { getBoss } from "../../lib/jobs/boss.js";
import {
  AVATARS_BUCKET,
  deleteStorageObjects,
  LINKEDIN_LOGOS_BUCKET,
  listStorageKeys,
} from "../../lib/storage/get-storage.js";
import { getStripeClient } from "../billing/stripe.js";
import { sendAccountDeletedEmail } from "../notifications/account-deleted.js";

/** `includeMetadata` gives the handler the retry count. */
const WORK_OPTIONS = { includeMetadata: true } as const;

async function deleteFiles(userId: string): Promise<void> {
  for (const bucket of [AVATARS_BUCKET, LINKEDIN_LOGOS_BUCKET]) {
    await deleteStorageObjects(bucket, await listStorageKeys(bucket, userId));
  }
}

async function cancelSubscription(
  stripeSubscriptionId: string,
  log: FastifyBaseLogger,
): Promise<void> {
  const stripe = getStripeClient();
  if (!stripe) {
    log.info(
      { stripeSubscriptionId },
      "Stripe is not configured on this deployment, so no subscription was cancelled",
    );
    return;
  }

  try {
    await stripe.subscriptions.cancel(stripeSubscriptionId);
  } catch (error) {
    // Stripe answers this for a subscription that is already cancelled, for example by an earlier
    // run that stopped before it could report success.
    if (error instanceof Stripe.errors.StripeError && error.code === "resource_missing") {
      return;
    }
    throw error;
  }
}

async function runTask(
  task: AccountCleanupTask,
  jobId: string,
  log: FastifyBaseLogger,
): Promise<void> {
  switch (task.kind) {
    case "cancel_subscription":
      await cancelSubscription(task.stripeSubscriptionId, log);
      return;
    case "delete_files":
      await deleteFiles(task.userId);
      return;
    case "send_email":
      await sendAccountDeletedEmail({ ...task, deletionId: jobId }, log);
      return;
    default:
      task satisfies never;
  }
}

/** What a log line may say about a task. The email address stays out of it. */
function describeTask(task: AccountCleanupTask): Record<string, string> {
  switch (task.kind) {
    case "cancel_subscription":
      return { kind: task.kind, stripeSubscriptionId: task.stripeSubscriptionId };
    case "delete_files":
      return { kind: task.kind, userId: task.userId };
    case "send_email":
      return { kind: task.kind };
    default:
      return task satisfies never;
  }
}

export async function registerAccountCleanupJob(log: FastifyBaseLogger): Promise<void> {
  await getBoss().work<AccountCleanupTask, void, typeof WORK_OPTIONS>(
    ACCOUNT_CLEANUP_QUEUE,
    WORK_OPTIONS,
    async (jobs) => {
      for (const job of jobs) {
        try {
          await runTask(job.data, job.id, log);
        } catch (error) {
          const context = { attempt: job.retryCount + 1, err: error, ...describeTask(job.data) };
          if (job.retryCount >= job.retryLimit) {
            log.error(context, "account cleanup: task failed, no retry left, finish it by hand");
          } else {
            log.warn(context, "account cleanup: task failed, it will be retried");
          }
          throw error;
        }
      }
    },
  );
}
