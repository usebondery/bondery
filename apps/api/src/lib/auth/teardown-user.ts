import { type PrismaClient, prisma } from "@bondery/db";
import { coerceSupportedLocale } from "@bondery/schemas/locale/supported-locale";
import { type AccountCleanupTask, enqueueAccountCleanup } from "../jobs/account-cleanup-jobs.js";
import logger from "../platform/logger.js";
import { runInTransaction } from "../sync/run-in-transaction.js";

type UserToDelete = {
  email: string;
  id: string;
};

/** The plan of a deletion that Better Auth runs, kept between its two hooks. */
const plannedCleanups = new Map<string, AccountCleanupTask[]>();

/** Pass `db` to join the transaction of the caller. */
async function deleteOAuthArtifactsForUser(
  userId: string,
  db: PrismaClient = prisma,
): Promise<void> {
  await runInTransaction(
    db,
    async (tx) => {
      await tx.oauthAccessToken.deleteMany({ where: { userId } });
      await tx.oauthRefreshToken.deleteMany({ where: { userId } });
      await tx.oauthConsent.deleteMany({ where: { userId } });
    },
    { timeoutMs: 15_000 },
  );
}

/**
 * Delete the rows that do not go with the user row, and say what is left to do outside Postgres.
 * Call it while the user still exists: the answer comes from rows that the deletion removes.
 */
async function prepareUserDeletion(
  user: UserToDelete,
  db: PrismaClient,
): Promise<AccountCleanupTask[]> {
  const settings = await db.userSettings.findUnique({
    select: { language: true },
    where: { userId: user.id },
  });
  const subscription = await db.subscription.findUnique({
    select: { status: true, stripeSubscriptionId: true },
    where: { userId: user.id },
  });

  await db.pendingSubscription.deleteMany({ where: { email: user.email } });
  await deleteOAuthArtifactsForUser(user.id, db);

  const tasks: AccountCleanupTask[] = [
    { kind: "delete_files", userId: user.id },
    {
      email: user.email,
      kind: "send_email",
      language: settings?.language ? coerceSupportedLocale(settings.language) : null,
    },
  ];
  if (subscription?.stripeSubscriptionId && subscription.status !== "canceled") {
    tasks.push({
      kind: "cancel_subscription",
      stripeSubscriptionId: subscription.stripeSubscriptionId,
    });
  }
  return tasks;
}

/**
 * The two hooks of a deletion that Better Auth runs itself (admin "remove user"). Its transaction
 * is not ours, so the jobs are written right after it and not with it.
 */
async function runUserDeleteBefore(user: UserToDelete): Promise<void> {
  const tasks = await runInTransaction(prisma, (tx) => prepareUserDeletion(user, tx), {
    timeoutMs: 15_000,
  });
  plannedCleanups.set(user.id, tasks);
}

async function runUserDeleteAfter(user: UserToDelete): Promise<void> {
  const tasks = plannedCleanups.get(user.id);
  plannedCleanups.delete(user.id);
  if (!tasks) {
    logger.error({ userId: user.id }, "No cleanup was planned for a deleted account");
    return;
  }
  await enqueueAccountCleanup(tasks);
}

export type { UserToDelete };
export {
  deleteOAuthArtifactsForUser,
  prepareUserDeletion,
  runUserDeleteAfter,
  runUserDeleteBefore,
};
