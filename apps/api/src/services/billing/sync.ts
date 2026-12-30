import { prisma } from "@bondery/db";
import type Stripe from "stripe";
import type { DomainContext } from "../../domains/_shared/context.js";
import { runInTransaction } from "../../lib/sync/run-in-transaction.js";
import { mapStripeStatus } from "./map-status.js";
import { getStripeClient } from "./stripe.js";
import { getSubscriptionPeriod, isScheduledToCancel } from "./stripe-helpers.js";
import {
  deletePendingSubscription,
  syncAiQuotaPeriod,
  upsertSubscription,
} from "./subscription.js";

type SubscriptionSyncResult =
  { synced: true; source: "pending" | "stripe_api" } | { synced: false; reason: string };

function extractMirrorFromStripeSubscription(subscription: Stripe.Subscription) {
  const [item] = subscription.items.data;
  const price = item?.price;
  const product = price?.product;
  const productName =
    typeof product === "object" && product !== null && "name" in product
      ? (product.name as string | null)
      : null;

  return {
    billingInterval: price?.recurring?.interval ?? null,
    currency: price?.currency ?? null,
    priceId: price?.id ?? null,
    productName,
    stripeStatus: subscription.status,
    trialEndsAt: subscription.trial_end ? new Date(subscription.trial_end * 1000) : null,
    unitAmount: price?.unit_amount ?? null,
  };
}

type StripeSubscriptionLookup =
  { status: "found"; subscription: Stripe.Subscription } | { status: "skipped"; reason: string };

/**
 * Read the user's current subscription from Stripe.
 *
 * Every call to Stripe sits inside this function, so a provider outage or a rejected key
 * degrades to a skipped sync. An unguarded Stripe failure used to leave the API as Stripe's
 * own status, and the webapp read Stripe's 401 as an expired Bondery session (issue #182).
 */
async function findStripeSubscription(
  ctx: DomainContext,
  stripe: Stripe,
): Promise<StripeSubscriptionLookup> {
  const { user, log } = ctx;

  try {
    let stripeCustomer: Stripe.Customer | null = null;

    try {
      const search = await stripe.customers.search({
        limit: 1,
        query: `metadata['bondery_user_id']:'${user.id}'`,
      });
      stripeCustomer = search.data[0] ?? null;
    } catch (error) {
      // The search index lags a fresh customer. The email lookup below still finds it.
      log?.warn(
        { err: error, userId: user.id },
        "subscription-sync: Stripe customer search failed",
      );
    }

    if (!stripeCustomer && user.email) {
      const listed = await stripe.customers.list({ email: user.email, limit: 1 });
      stripeCustomer = listed.data[0] ?? null;
    }

    if (!stripeCustomer) {
      log?.info({ userId: user.id }, "subscription-sync: no Stripe customer found");
      return { reason: "no_stripe_customer", status: "skipped" };
    }

    const subscriptions = await stripe.subscriptions.list({
      customer: stripeCustomer.id,
      limit: 10,
      status: "all",
    });

    const activeSub =
      subscriptions.data.find(
        (s) =>
          s.status === "active" ||
          s.status === "trialing" ||
          (s.status === "canceled" && isScheduledToCancel(s)),
      ) ?? subscriptions.data[0];

    if (!activeSub) {
      log?.info(
        { stripeCustomerId: stripeCustomer.id, userId: user.id },
        "subscription-sync: no active Stripe subscription found",
      );
      return { reason: "no_active_subscription", status: "skipped" };
    }

    return { status: "found", subscription: activeSub };
  } catch (error) {
    log?.warn({ err: error, userId: user.id }, "subscription-sync: Stripe lookup failed");
    return { reason: "stripe_unavailable", status: "skipped" };
  }
}

export type { SubscriptionSyncResult };

export async function syncSubscriptionFromStripe(
  ctx: DomainContext,
): Promise<SubscriptionSyncResult> {
  const { user, log } = ctx;
  const { email } = user;

  // A deployment without Stripe keys holds no Stripe data to claim: the webhook that writes
  // pending_subscriptions needs the same keys. Answer before any database or network work, so
  // a sync on a self-host without billing costs nothing and reaches no provider.
  const stripe = getStripeClient();
  if (!stripe) {
    log?.warn({ userId: user.id }, "subscription-sync: Stripe not configured");
    return { reason: "stripe_not_configured", synced: false };
  }

  if (email) {
    const pending = await prisma.pendingSubscription.findUnique({
      where: { email },
    });

    if (pending) {
      await runInTransaction(prisma, async (tx) => {
        await upsertSubscription(tx, {
          cancelAtPeriodEnd: pending.cancelAtPeriodEnd,
          currentPeriodEnd: pending.currentPeriodEnd,
          currentPeriodStart: null,
          status: pending.status,
          stripeCustomerId: pending.stripeCustomerId,
          stripeSubscriptionId: pending.stripeSubscriptionId,
          userId: user.id,
        });

        if (pending.currentPeriodEnd) {
          await syncAiQuotaPeriod(tx, user.id, pending.currentPeriodEnd, log ?? undefined);
        }

        await deletePendingSubscription(tx, email);
      });

      log?.info(
        { email, userId: user.id },
        "subscription-sync: claimed from pending_subscriptions",
      );
      return { source: "pending", synced: true };
    }
  }

  const lookup = await findStripeSubscription(ctx, stripe);

  if (lookup.status === "skipped") {
    return { reason: lookup.reason, synced: false };
  }

  const activeSub = lookup.subscription;
  const cancelAtPeriodEnd = isScheduledToCancel(activeSub);
  const status = mapStripeStatus(activeSub.status, cancelAtPeriodEnd);
  const { currentPeriodEnd, currentPeriodStart } = getSubscriptionPeriod(activeSub);
  const mirror = extractMirrorFromStripeSubscription(activeSub);

  await runInTransaction(prisma, async (tx) => {
    await upsertSubscription(tx, {
      cancelAtPeriodEnd,
      currentPeriodEnd,
      currentPeriodStart,
      mirror,
      status,
      stripeCustomerId:
        typeof activeSub.customer === "string" ? activeSub.customer : activeSub.customer.id,
      stripeSubscriptionId: activeSub.id,
      userId: user.id,
    });

    if (currentPeriodEnd) {
      await syncAiQuotaPeriod(tx, user.id, currentPeriodEnd, log ?? undefined);
    }
  });

  log?.info({ status, userId: user.id }, "subscription-sync: synced from Stripe API");
  return { source: "stripe_api", synced: true };
}
