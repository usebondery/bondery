import type { PrismaClient } from "@bondery/db";
import type { FastifyBaseLogger } from "fastify";
import type Stripe from "stripe";
import { mapStripeStatus } from "../map-status.js";
import { getSubscriptionPeriod, isScheduledToCancel } from "../stripe-helpers.js";
import {
  findUserIdByEmail,
  type SubscriptionMirrorFields,
  storePendingSubscription,
  syncAiQuotaPeriod,
  upsertSubscription,
} from "../subscription.js";

const UUID_PATTERN = /^[0-9a-f-]{36}$/iu;

function customerId(customer: string | Stripe.Customer | Stripe.DeletedCustomer): string {
  return typeof customer === "string" ? customer : customer.id;
}

function customerEmail(
  customer: string | Stripe.Customer | Stripe.DeletedCustomer | null,
): string | null {
  if (!customer || typeof customer === "string") {
    return null;
  }
  if ("deleted" in customer && customer.deleted) {
    return null;
  }
  return customer.email ?? null;
}

function extractMirrorFromStripeSubscription(
  subscription: Stripe.Subscription,
): SubscriptionMirrorFields {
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

export class SubscriptionUserMissingError extends Error {
  readonly userId: string;

  constructor(userId: string) {
    super("subscription user missing");
    this.name = "SubscriptionUserMissingError";
    this.userId = userId;
  }
}

export type SubscriptionWebhookWriteResult = {
  analytics: "cancel" | "create" | null;
  mirror: SubscriptionMirrorFields;
  subscription: Stripe.Subscription;
  userId: string;
} | null;

export async function upsertSubscriptionFromStripe(
  db: PrismaClient,
  subscription: Stripe.Subscription,
  log?: FastifyBaseLogger,
  options?: { eventType?: string },
): Promise<SubscriptionWebhookWriteResult> {
  const email =
    subscription.metadata["email"] ??
    customerEmail(
      typeof subscription.customer === "string" ? null : (subscription.customer as Stripe.Customer),
    );

  const externalId = subscription.metadata["bondery_user_id"];
  const isValidUuid =
    externalId !== null && externalId !== undefined && UUID_PATTERN.test(externalId);

  let userId: string | null = isValidUuid ? externalId : null;

  if (!userId && email) {
    userId = await findUserIdByEmail(db, email);
  }

  const stripeCustomerId = customerId(subscription.customer);
  const cancelAtPeriodEnd = isScheduledToCancel(subscription);
  const status = mapStripeStatus(subscription.status, cancelAtPeriodEnd);
  const { currentPeriodEnd, currentPeriodStart } = getSubscriptionPeriod(subscription);
  const mirror = extractMirrorFromStripeSubscription(subscription);

  if (!userId) {
    if (!email) {
      log?.warn(
        { stripeSubscriptionId: subscription.id },
        "stripe-webhook: no user or email — skipping subscription upsert",
      );
      return null;
    }

    await storePendingSubscription(db, {
      cancelAtPeriodEnd,
      currentPeriodEnd,
      email,
      status,
      stripeCustomerId,
      stripeSubscriptionId: subscription.id,
    });
    log?.info(
      { email, stripeSubscriptionId: subscription.id },
      "stripe-webhook: stored pending subscription",
    );
    return null;
  }

  const result = await upsertSubscription(db, {
    cancelAtPeriodEnd,
    currentPeriodEnd,
    currentPeriodStart,
    mirror,
    status,
    stripeCustomerId,
    stripeSubscriptionId: subscription.id,
    userId,
  });

  if (result === "user_missing") {
    // Postgres refuses later statements after this failure, so the caller maps it
    // outside the transaction and still records the event.
    throw new SubscriptionUserMissingError(userId);
  }

  // The chat allowance follows the paid period, so its window ends when this one does.
  // A new period end starts a new window; Stripe redelivery passes the same end twice.
  if (currentPeriodEnd) {
    await syncAiQuotaPeriod(db, userId, currentPeriodEnd, log);
  }

  log?.info(
    { status, stripeSubscriptionId: subscription.id, userId },
    "stripe-webhook: subscription updated",
  );

  let analytics: "cancel" | "create" | null = null;
  if (options?.eventType === "customer.subscription.created") {
    analytics = "create";
  }
  if (options?.eventType === "customer.subscription.deleted") {
    analytics = "cancel";
  }

  return { analytics, mirror, subscription, userId };
}

export async function retrieveCheckoutSubscription(
  session: Stripe.Checkout.Session,
  log?: FastifyBaseLogger,
): Promise<Stripe.Subscription | null> {
  const subscriptionId =
    typeof session.subscription === "string" ? session.subscription : session.subscription?.id;

  if (!subscriptionId) {
    log?.info({ sessionId: session.id }, "stripe-webhook: checkout session has no subscription");
    return null;
  }

  const { getStripeClient } = await import("../stripe.js");
  const stripe = getStripeClient();

  // The webhook route is gated on `billing`, so this is the boot wiring disagreeing with the
  // snapshot. Throwing keeps the event retryable: a restart with the keys in place processes it.
  if (!stripe) {
    throw new Error("Stripe is not configured on this deployment");
  }

  return stripe.subscriptions.retrieve(subscriptionId);
}
