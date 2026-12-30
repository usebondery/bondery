import type { PrismaClient } from "@bondery/db";
import { prisma } from "@bondery/db";
import type { FastifyBaseLogger } from "fastify";
import { isForeignKeyViolation, isUniqueViolation } from "../../domains/_shared/prisma-helpers.js";
import { rpcSyncAiQuotaPeriod } from "../../lib/data/rpc.js";
import { internal } from "../../lib/platform/errors/http-errors.js";

export type SubscriptionMirrorFields = {
  billingInterval?: string | null;
  currency?: string | null;
  paymentFailureCount?: number;
  priceId?: string | null;
  productName?: string | null;
  stripeStatus?: string | null;
  trialEndsAt?: Date | null;
  unitAmount?: number | null;
};

export async function findUserIdByEmail(db: PrismaClient, email: string): Promise<string | null> {
  const user = await db.user.findFirst({
    select: { id: true },
    where: { email },
  });

  return user?.id ?? null;
}

/** `user_missing` means the user row is gone (deleted account), so nothing was written. */
export type UpsertSubscriptionResult = "saved" | "user_missing";

export async function upsertSubscription(
  db: PrismaClient,
  input: {
    cancelAtPeriodEnd: boolean;
    currentPeriodEnd: Date | null;
    currentPeriodStart: Date | null;
    mirror?: SubscriptionMirrorFields;
    status: string;
    stripeCustomerId: string;
    stripeSubscriptionId: string;
    userId: string;
  },
): Promise<UpsertSubscriptionResult> {
  const {
    cancelAtPeriodEnd,
    currentPeriodEnd,
    currentPeriodStart,
    mirror = {},
    status,
    stripeCustomerId,
    stripeSubscriptionId,
    userId,
  } = input;
  const data = {
    billingInterval: mirror.billingInterval ?? null,
    cancelAtPeriodEnd,
    currency: mirror.currency ?? null,
    currentPeriodEnd,
    currentPeriodStart,
    paymentFailureCount: mirror.paymentFailureCount ?? 0,
    priceId: mirror.priceId ?? null,
    productName: mirror.productName ?? null,
    status,
    stripeCustomerId,
    stripeStatus: mirror.stripeStatus ?? null,
    stripeSubscriptionId,
    trialEndsAt: mirror.trialEndsAt ?? null,
    unitAmount: mirror.unitAmount ?? null,
    userId,
  };

  try {
    await db.subscription.upsert({
      create: data,
      update: {
        billingInterval: data.billingInterval,
        cancelAtPeriodEnd: data.cancelAtPeriodEnd,
        currency: data.currency,
        currentPeriodEnd: data.currentPeriodEnd,
        currentPeriodStart: data.currentPeriodStart,
        paymentFailureCount: data.paymentFailureCount,
        priceId: data.priceId,
        productName: data.productName,
        status: data.status,
        stripeCustomerId: data.stripeCustomerId,
        stripeStatus: data.stripeStatus,
        stripeSubscriptionId: data.stripeSubscriptionId,
        trialEndsAt: data.trialEndsAt,
        unitAmount: data.unitAmount,
      },
      where: { userId },
    });
    return "saved";
  } catch (error) {
    if (isForeignKeyViolation(error)) {
      return "user_missing";
    }
    // A second user must not take this Stripe subscription id. Surface that conflict.
    if (isUniqueViolation(error)) {
      throw error;
    }
    throw internal("billing_subscription_upsert_failed", error);
  }
}

export async function storePendingSubscription(
  db: PrismaClient,
  input: {
    cancelAtPeriodEnd: boolean;
    currentPeriodEnd: Date | null;
    email: string;
    status: string;
    stripeCustomerId: string;
    stripeSubscriptionId: string;
  },
): Promise<void> {
  const {
    cancelAtPeriodEnd,
    currentPeriodEnd,
    email,
    status,
    stripeCustomerId,
    stripeSubscriptionId,
  } = input;
  try {
    await db.pendingSubscription.upsert({
      create: {
        cancelAtPeriodEnd,
        currentPeriodEnd,
        email,
        status,
        stripeCustomerId,
        stripeSubscriptionId,
      },
      update: {
        cancelAtPeriodEnd,
        currentPeriodEnd,
        status,
        stripeCustomerId,
        stripeSubscriptionId,
      },
      where: { email },
    });
  } catch (error) {
    throw internal("billing_pending_subscription_store_failed", error);
  }
}

export async function deletePendingSubscription(db: PrismaClient, email: string): Promise<void> {
  await db.pendingSubscription.deleteMany({ where: { email } });
}

/**
 * Point the AI usage period at the paid period end, so the usage screen and the
 * chat gate name the same reset date as the renewal line above them.
 *
 * A new period end opens a new usage window. Stripe redelivers events, so the
 * same end passes more than once and changes nothing after the first time.
 */
export async function syncAiQuotaPeriod(
  db: PrismaClient,
  userId: string,
  periodEnd: Date,
  log?: FastifyBaseLogger,
): Promise<void> {
  try {
    await rpcSyncAiQuotaPeriod(db, userId, periodEnd);
  } catch (error) {
    throw internal("billing_subscription_upsert_failed", error);
  }

  log?.info(
    { periodEnd: periodEnd.toISOString(), userId },
    "stripe-webhook: ai usage period synced",
  );
}

/*
 * The three updates below return how many rows changed instead of throwing when there
 * is no row. Stripe does not order its events: an invoice event can arrive before the
 * subscription event, and a buyer with no account yet only has a pending subscription.
 */

export async function resetPaymentFailureCount(
  db: PrismaClient,
  stripeSubscriptionId: string,
): Promise<number> {
  try {
    const { count } = await db.subscription.updateMany({
      data: { paymentFailureCount: 0 },
      where: { stripeSubscriptionId },
    });
    return count;
  } catch (error) {
    throw internal("billing_subscription_upsert_failed", error);
  }
}

export async function setPaymentFailureCount(
  db: PrismaClient,
  stripeSubscriptionId: string,
  attemptCount: number,
): Promise<number> {
  try {
    const { count } = await db.subscription.updateMany({
      data: { paymentFailureCount: attemptCount },
      where: { stripeSubscriptionId },
    });
    return count;
  } catch (error) {
    throw internal("billing_subscription_upsert_failed", error);
  }
}

export async function markTrialEndingEmailSent(
  db: PrismaClient,
  stripeSubscriptionId: string,
): Promise<number> {
  try {
    const { count } = await db.subscription.updateMany({
      data: { trialEndingEmailSentAt: new Date() },
      where: { stripeSubscriptionId },
    });
    return count;
  } catch (error) {
    throw internal("billing_subscription_upsert_failed", error);
  }
}

export async function getSubscriptionByStripeId(
  db: PrismaClient,
  stripeSubscriptionId: string,
): Promise<{
  trialEndingEmailSentAt: string | null;
  userId: string;
} | null> {
  try {
    const row = await db.subscription.findUnique({
      select: { trialEndingEmailSentAt: true, userId: true },
      where: { stripeSubscriptionId },
    });

    if (!row) {
      return null;
    }

    return {
      trialEndingEmailSentAt: row.trialEndingEmailSentAt?.toISOString() ?? null,
      userId: row.userId,
    };
  } catch (error) {
    throw internal("billing_subscription_upsert_failed", error);
  }
}

/**
 * Read a user's subscription row for display in routes.
 * Returns null when no subscription exists.
 */
export async function getUserSubscription(userId: string): Promise<{
  billingInterval: string | null;
  cancelAtPeriodEnd: boolean;
  currency: string | null;
  currentPeriodEnd: Date | null;
  paymentFailureCount: number | null;
  productName: string | null;
  status: string;
  stripeCustomerId: string;
  stripeStatus: string | null;
  trialEndsAt: Date | null;
  unitAmount: number | null;
} | null> {
  const row = await prisma.subscription.findUnique({
    select: {
      billingInterval: true,
      cancelAtPeriodEnd: true,
      currency: true,
      currentPeriodEnd: true,
      paymentFailureCount: true,
      productName: true,
      status: true,
      stripeCustomerId: true,
      stripeStatus: true,
      trialEndsAt: true,
      unitAmount: true,
    },
    where: { userId },
  });

  if (!row) {
    return null;
  }

  return row;
}

export { mapStripeStatus } from "./map-status.js";
