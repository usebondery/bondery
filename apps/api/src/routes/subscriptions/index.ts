/**
 * Subscription Status API Route
 * Returns the authenticated user's subscription status for frontend gating.
 *
 * Stripe billing mirror — subscription display fields come from the DB (webhook-maintained).
 * before large refactors in this folder (`checkout`, `portal`, `sync`, webhooks).
 *
 * This route is deliberately **not** gated on the `billing` feature. It carries the chat quota
 * and the plan every deployment has, and `upgradesEnabled: false` is how a client learns that
 * this deployment sells nothing. A 404 here would take the quota with it.
 */

import type { SubscriptionStatus } from "@bondery/schemas";
import { subscriptionStatusSchema } from "@bondery/schemas";
import { EXAMPLE_SUBSCRIPTION_STATUS_RESPONSE } from "@bondery/schemas/openapi/fixtures/responses";
import type { FastifyZodOpenApiSchema } from "fastify-zod-openapi";
import { z } from "zod";
import { getAuth } from "../../lib/platform/auth/strategies.js";
import type { AppRoutePlugin } from "../../lib/platform/fastify-types.js";
import { withOkResponse } from "../../lib/platform/openapi/responses.js";
import {
  hasPremiumAccess,
  PAST_DUE_ACCESS_FAILURE_LIMIT,
} from "../../services/billing/entitlements.js";
import { getUserSubscription } from "../../services/billing/subscription.js";
import {
  checkChatQuota,
  FREE_MESSAGE_LIMIT,
  isAiQuotaEnforced,
  PREMIUM_MESSAGE_LIMIT,
} from "../../services/chat/quota.js";

const subscriptionStatusResponseSchema = z
  .object({
    data: subscriptionStatusSchema.describe("Subscription status for this account"),
    success: z.boolean().describe("True when the request completed"),
  })
  .meta({ example: EXAMPLE_SUBSCRIPTION_STATUS_RESPONSE });

const BILLING_STATUSES: NonNullable<SubscriptionStatus["billingStatus"]>[] = [
  "incomplete",
  "incomplete_expired",
  "trialing",
  "active",
  "past_due",
  "canceled",
  "unpaid",
];

const BILLING_INTERVALS: NonNullable<SubscriptionStatus["recurringInterval"]>[] = ["month", "year"];

function toBillingStatus(value: string | null | undefined): SubscriptionStatus["billingStatus"] {
  return value &&
    BILLING_STATUSES.includes(value as NonNullable<SubscriptionStatus["billingStatus"]>)
    ? (value as SubscriptionStatus["billingStatus"])
    : null;
}

function toBillingInterval(
  value: string | null | undefined,
): SubscriptionStatus["recurringInterval"] {
  return value &&
    BILLING_INTERVALS.includes(value as NonNullable<SubscriptionStatus["recurringInterval"]>)
    ? (value as SubscriptionStatus["recurringInterval"])
    : null;
}

export const subscriptionRoutes: AppRoutePlugin = async (fastify) => {
  fastify.addHook("onRoute", (routeOptions) => {
    if (routeOptions.schema) {
      routeOptions.schema.tags = ["Subscriptions"];
    }
  });

  fastify.get(
    "/",
    {
      schema: {
        description: "Get the authenticated user's subscription status and chat quota.",
        response: withOkResponse(subscriptionStatusResponseSchema, "Subscription status"),
        summary: "Fetch your subscription",
      } satisfies FastifyZodOpenApiSchema,
    },
    async (request) => {
      const { user } = getAuth(request);

      const subscription = await getUserSubscription(user.id);

      const premiumAccess = hasPremiumAccess(
        subscription
          ? {
              paymentFailureCount: subscription.paymentFailureCount ?? 0,
              status: subscription.status,
            }
          : null,
      );

      const quota = await checkChatQuota(user.id, fastify.features, premiumAccess);
      const quotaEnforced = isAiQuotaEnforced(fastify.features);
      const planLimit = quota.plan === "premium" ? PREMIUM_MESSAGE_LIMIT : FREE_MESSAGE_LIMIT;

      const paymentBlocked =
        subscription?.status === "past_due" &&
        (subscription.paymentFailureCount ?? 0) >= PAST_DUE_ACCESS_FAILURE_LIMIT;

      const status: SubscriptionStatus = {
        /**
         * 0 when nothing is capped. Both allowance meters already treat a limit of 0 as
         * "nothing to show", so a client that has not adopted `aiQuotaEnforced` hides the meter
         * instead of blocking chat at a limit this deployment does not apply.
         */
        aiMessageLimit: quotaEnforced ? planLimit : 0,
        aiMessagesUsed: quota.messagesUsed,
        aiMonthlyResetAt: quota.resetAt,
        aiQuotaEnforced: quotaEnforced,
        amount: subscription?.unitAmount ?? null,
        billingStatus: toBillingStatus(subscription?.stripeStatus),
        cancelAtPeriodEnd: subscription?.cancelAtPeriodEnd ?? false,
        canUseChat: quota.allowed,
        currency: subscription?.currency ?? null,
        currentPeriodEnd: subscription?.currentPeriodEnd?.toISOString() ?? null,
        paymentBlocked,
        plan: quota.plan,
        productName: subscription?.productName ?? null,
        recurringInterval: toBillingInterval(subscription?.billingInterval),
        trialEndsAt: subscription?.trialEndsAt?.toISOString() ?? null,
        upgradesEnabled: fastify.features.billing.state === "available",
      };

      return { data: status, success: true };
    },
  );
};
