/**
 * Billing writes commit together. A Stripe event replay is a no-op, and a quota
 * failure rolls back the subscription change and the event row.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { prisma } from "@bondery/db";
import { API_ROUTES } from "@bondery/helpers/globals/paths";
import { generateId } from "@bondery/helpers/ids";
import Stripe from "stripe";
import { loadTestEnv } from "./load-test-env.js";

const WEBHOOK_SECRET = "whsec_billing_atomic_writes_test";
const QUOTA_FAIL_FUNCTION = "billing_atomic_fail_quota";
const QUOTA_FAIL_TRIGGER = "billing_atomic_fail_quota_trigger";

loadTestEnv();
process.env["BONDERY_PRIVATE_STRIPE_WEBHOOK_SECRET"] = WEBHOOK_SECRET;
process.env["BONDERY_PRIVATE_STRIPE_SECRET_KEY"] ??= "sk_test_billing_atomic_writes_test";
process.env["BONDERY_PUBLIC_STRIPE_PRICE_ID_MONTHLY"] ??= "price_monthly_atomic_test";
process.env["BONDERY_PUBLIC_STRIPE_PRICE_ID_ANNUAL"] ??= "price_annual_atomic_test";
process.env["BONDERY_PUBLIC_STRIPE_PUBLISHABLE_KEY"] ??= "pk_test_billing_atomic_writes_test";
process.env["BONDERY_PUBLIC_BILLING_UPGRADES_ENABLED"] = "true";

const { createTestApp } = await import("./create-test-app.js");
const { configureBilling } = await import("../services/billing/stripe.js");
const { syncSubscriptionFromStripe } = await import("../services/billing/sync.js");

const stripe = new Stripe("sk_test_signing_only");

describe("billing atomic writes", () => {
  let app: Awaited<ReturnType<typeof createTestApp>>;
  const createdUserIds: string[] = [];
  const createdEventIds: string[] = [];
  const createdSubscriptionIds: string[] = [];
  const createdEmails: string[] = [];

  function uniqueId(prefix: string): string {
    return `${prefix}_test_${generateId().replaceAll("-", "")}`;
  }

  async function seedUser(): Promise<{ email: string; id: string }> {
    const userId = generateId();
    const email = `billing-atomic-${userId}@example.com`;
    await prisma.user.create({
      data: {
        email,
        emailVerified: true,
        id: userId,
        name: "Billing Atomic Test",
      },
    });
    await prisma.userSettings.create({
      data: {
        aiMessagesMonthResetAt: new Date(),
        id: generateId(),
        nextReminderAtUtc: new Date(),
        userId,
      },
    });
    createdUserIds.push(userId);
    createdEmails.push(email);
    return { email, id: userId };
  }

  function subscriptionObject(subscriptionId: string, userId: string, periodEnd?: number) {
    const now = Math.floor(Date.now() / 1000);
    createdSubscriptionIds.push(subscriptionId);
    return {
      cancel_at: null,
      cancel_at_period_end: false,
      customer: "cus_test_atomic",
      id: subscriptionId,
      items: {
        data: [
          {
            current_period_end: periodEnd ?? now + 30 * 24 * 60 * 60,
            current_period_start: now,
            price: {
              currency: "usd",
              id: "price_test_atomic",
              product: "prod_test_atomic",
              recurring: { interval: "month" },
              unit_amount: 1000,
            },
          },
        ],
      },
      metadata: { bondery_user_id: userId },
      object: "subscription",
      status: "active",
      trial_end: null,
    };
  }

  async function deliver(type: string, object: unknown, eventId = uniqueId("evt")) {
    createdEventIds.push(eventId);
    const payload = JSON.stringify({ data: { object }, id: eventId, object: "event", type });
    const signature = stripe.webhooks.generateTestHeaderString({
      payload,
      secret: WEBHOOK_SECRET,
    });
    const response = await app.inject({
      headers: { "content-type": "application/json", "stripe-signature": signature },
      method: "POST",
      payload,
      url: API_ROUTES.WEBHOOKS_STRIPE,
    });
    return { eventId, response };
  }

  async function failQuotaWritesOf(userId: string): Promise<void> {
    await prisma.$executeRawUnsafe(`
    CREATE OR REPLACE FUNCTION ${QUOTA_FAIL_FUNCTION}() RETURNS trigger AS $$
    BEGIN
      IF NEW.user_id = '${userId}'::uuid THEN
        RAISE EXCEPTION 'billing atomic test: forced quota write failure';
      END IF;
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql`);
    await prisma.$executeRawUnsafe(`
    CREATE TRIGGER ${QUOTA_FAIL_TRIGGER}
    BEFORE UPDATE ON user_settings
    FOR EACH ROW EXECUTE FUNCTION ${QUOTA_FAIL_FUNCTION}()`);
  }

  async function restoreQuotaWrites(): Promise<void> {
    await prisma.$executeRawUnsafe(`DROP TRIGGER IF EXISTS ${QUOTA_FAIL_TRIGGER} ON user_settings`);
    await prisma.$executeRawUnsafe(`DROP FUNCTION IF EXISTS ${QUOTA_FAIL_FUNCTION}()`);
  }

  before(async () => {
    await restoreQuotaWrites();
    app = await createTestApp();
    configureBilling({
      monthlyPriceId: "price_monthly_atomic_test",
      secretKey: "sk_test_billing_atomic_writes_test",
      webhookSecret: WEBHOOK_SECRET,
    });
  });

  after(async () => {
    await restoreQuotaWrites();
    await prisma.subscription.deleteMany({
      where: { stripeSubscriptionId: { in: createdSubscriptionIds } },
    });
    await prisma.pendingSubscription.deleteMany({ where: { email: { in: createdEmails } } });
    await prisma.stripeWebhookEvent.deleteMany({ where: { eventId: { in: createdEventIds } } });
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    await app.close();
  });

  it("acknowledges a replayed subscription event and records it once", async () => {
    const user = await seedUser();
    const subscriptionId = uniqueId("sub");
    const subscription = subscriptionObject(subscriptionId, user.id);
    const first = await deliver("customer.subscription.created", subscription);
    const second = await deliver("customer.subscription.created", subscription, first.eventId);

    assert.equal(first.response.statusCode, 200, first.response.body);
    assert.equal(second.response.statusCode, 200, second.response.body);
    assert.equal(await prisma.stripeWebhookEvent.count({ where: { eventId: first.eventId } }), 1);
    assert.equal(await prisma.subscription.count({ where: { userId: user.id } }), 1);
  });

  it("acknowledges the same event delivered in parallel", async () => {
    const user = await seedUser();
    const subscriptionId = uniqueId("sub");
    const subscription = subscriptionObject(subscriptionId, user.id);
    const eventId = uniqueId("evt");

    const [first, second] = await Promise.all([
      deliver("customer.subscription.created", subscription, eventId),
      deliver("customer.subscription.created", subscription, eventId),
    ]);

    assert.equal(first.response.statusCode, 200, first.response.body);
    assert.equal(second.response.statusCode, 200, second.response.body);
    assert.equal(await prisma.stripeWebhookEvent.count({ where: { eventId } }), 1);
    assert.equal(await prisma.subscription.count({ where: { userId: user.id } }), 1);
  });

  it("rolls back the subscription and the event row when the quota step fails", async () => {
    const user = await seedUser();
    const subscriptionId = uniqueId("sub");
    const subscription = subscriptionObject(subscriptionId, user.id);
    const eventId = uniqueId("evt");

    await failQuotaWritesOf(user.id);
    try {
      const failed = await deliver("customer.subscription.created", subscription, eventId);
      assert.equal(failed.response.statusCode, 500, failed.response.body);
      assert.equal(
        await prisma.subscription.count({ where: { stripeSubscriptionId: subscriptionId } }),
        0,
      );
      assert.equal(await prisma.stripeWebhookEvent.count({ where: { eventId } }), 0);
    } finally {
      await restoreQuotaWrites();
    }

    const retried = await deliver("customer.subscription.created", subscription, eventId);
    assert.equal(retried.response.statusCode, 200, retried.response.body);
    assert.equal(
      await prisma.subscription.count({ where: { stripeSubscriptionId: subscriptionId } }),
      1,
    );
    assert.equal(await prisma.stripeWebhookEvent.count({ where: { eventId } }), 1);
  });

  it("rolls back a pending claim when the quota step fails", async () => {
    const user = await seedUser();
    const subscriptionId = uniqueId("sub");
    createdSubscriptionIds.push(subscriptionId);
    const periodEnd = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    await prisma.pendingSubscription.create({
      data: {
        cancelAtPeriodEnd: false,
        currentPeriodEnd: periodEnd,
        email: user.email,
        status: "active",
        stripeCustomerId: "cus_pending_atomic",
        stripeSubscriptionId: subscriptionId,
      },
    });

    await failQuotaWritesOf(user.id);
    try {
      await assert.rejects(() =>
        syncSubscriptionFromStripe({
          user: { email: user.email, id: user.id },
        }),
      );
      assert.equal(await prisma.subscription.count({ where: { userId: user.id } }), 0);
      assert.equal(await prisma.pendingSubscription.count({ where: { email: user.email } }), 1);
    } finally {
      await restoreQuotaWrites();
    }

    const claimed = await syncSubscriptionFromStripe({
      user: { email: user.email, id: user.id },
    });
    assert.equal(claimed.synced, true);
    assert.equal(await prisma.subscription.count({ where: { userId: user.id } }), 1);
    assert.equal(await prisma.pendingSubscription.count({ where: { email: user.email } }), 0);
  });
});
