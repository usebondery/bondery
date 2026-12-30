import { type PrismaClient, prisma } from "@bondery/db";
import type { SupportedLocale } from "@bondery/schemas/locale/supported-locale";
import type { FastifyBaseLogger } from "fastify";
import logger from "../platform/logger.js";
import {
  AVATARS_BUCKET,
  deleteStorageObjects,
  LINKEDIN_LOGOS_BUCKET,
  listStorageKeys,
} from "../storage/get-storage.js";
import { runInTransaction } from "../sync/run-in-transaction.js";

type UserDeletionSnapshot = {
  email: string;
  id: string;
  language?: SupportedLocale | null;
  name?: string | null;
};

const pendingDeletionEmails = new Map<string, UserDeletionSnapshot>();

function takeDeletionSnapshot(userId: string): UserDeletionSnapshot | undefined {
  const snapshot = pendingDeletionEmails.get(userId);
  pendingDeletionEmails.delete(userId);
  return snapshot;
}

/**
 * Delete every file of an account that is gone from the database. Never throws: a storage
 * failure must not block the deletion, and the nightly file sweep removes what is left.
 */
async function discardUserStorageFiles(userId: string, log?: FastifyBaseLogger): Promise<void> {
  await Promise.all(
    [AVATARS_BUCKET, LINKEDIN_LOGOS_BUCKET].map(async (bucket) => {
      try {
        await deleteStorageObjects(bucket, await listStorageKeys(bucket, userId));
      } catch (error) {
        (log ?? logger).error(
          { bucket, err: error, userId },
          "Could not delete the files of a deleted account; the nightly sweep removes them",
        );
      }
    }),
  );
}

async function cancelStripeSubscriptionIfAny(
  userId: string,
  log?: FastifyBaseLogger,
): Promise<void> {
  const subscription = await prisma.subscription.findFirst({
    select: { status: true, stripeSubscriptionId: true },
    where: { userId },
  });

  if (!subscription?.stripeSubscriptionId) {
    return;
  }

  if (subscription.status === "canceled") {
    return;
  }

  try {
    const { getStripeClient } = await import("../../services/billing/stripe.js");
    const stripe = getStripeClient();

    // A deployment that holds no Stripe keys has nothing to cancel there. Deleting the account
    // must still finish, so this is a log line and not a failure.
    if (!stripe) {
      log?.info(
        { stripeSubscriptionId: subscription.stripeSubscriptionId, userId },
        "Stripe is not configured on this deployment, so no subscription was cancelled",
      );
      return;
    }

    await stripe.subscriptions.cancel(subscription.stripeSubscriptionId);
  } catch (error) {
    log?.warn(
      { err: error, stripeSubscriptionId: subscription.stripeSubscriptionId, userId },
      "Failed to cancel Stripe subscription during account deletion",
    );
  }
}

export type { UserDeletionSnapshot };

export function snapshotUserForDeletion(user: UserDeletionSnapshot): void {
  pendingDeletionEmails.set(user.id, {
    email: user.email,
    id: user.id,
    language: user.language ?? null,
    name: user.name ?? null,
  });
}

/** Pass `db` to join the transaction of the caller. */
export async function deleteOAuthArtifactsForUser(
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

export async function runUserDeleteBefore(
  user: UserDeletionSnapshot,
  log?: FastifyBaseLogger,
): Promise<void> {
  const { getUserSettingsLanguage } = await import("./get-user-settings-language.js");
  const language = await getUserSettingsLanguage(user.id);

  snapshotUserForDeletion({
    ...user,
    language,
  });
  await deleteOAuthArtifactsForUser(user.id);
  await cancelStripeSubscriptionIfAny(user.id, log);

  try {
    const { deletePendingSubscription } = await import("../../services/billing/subscription.js");
    await deletePendingSubscription(prisma, user.email);
  } catch (error) {
    log?.warn({ err: error, userId: user.id }, "Failed to delete pending subscription row");
  }
}

export async function runUserDeleteAfter(
  user: UserDeletionSnapshot,
  log?: FastifyBaseLogger,
): Promise<void> {
  const snapshot = takeDeletionSnapshot(user.id) ?? user;
  await discardUserStorageFiles(user.id, log);

  try {
    const { sendAccountDeletedEmail } = await import(
      "../../services/notifications/account-deleted.js"
    );
    await sendAccountDeletedEmail(
      {
        email: snapshot.email,
        language: snapshot.language,
        userName: snapshot.name,
      },
      log,
    );
  } catch (error) {
    log?.error({ err: error, userId: user.id }, "Failed to send account-deleted email");
  }
}

export async function deleteUserWithTeardown(
  user: UserDeletionSnapshot,
  log?: FastifyBaseLogger,
): Promise<void> {
  await runUserDeleteBefore(user, log);

  try {
    await prisma.user.delete({ where: { id: user.id } });
  } catch (error) {
    log?.warn({ err: error, userId: user.id }, "Prisma user delete failed during account teardown");
    throw error;
  }

  await runUserDeleteAfter(user, log);
}
