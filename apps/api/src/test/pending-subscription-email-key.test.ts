/**
 * `storePendingSubscription` upserts on email. The row that remains must hold the
 * second write. Needs the `pending_subscriptions` primary key on `email`.
 */
import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { prisma } from "@bondery/db";
import { storePendingSubscription } from "../services/billing/subscription.js";
import { loadTestEnv } from "./load-test-env.js";

loadTestEnv();

const EMAIL = `pending-email-key-${Date.now()}@example.test`;

describe("pending subscription email key", () => {
  after(async () => {
    await prisma.pendingSubscription.deleteMany({ where: { email: EMAIL } });
  });

  it("stores a pending subscription twice for one email and keeps the second values", async () => {
    await storePendingSubscription(prisma, {
      cancelAtPeriodEnd: false,
      currentPeriodEnd: new Date("2026-01-01T00:00:00.000Z"),
      email: EMAIL,
      status: "trialing",
      stripeCustomerId: "cus_first",
      stripeSubscriptionId: "sub_first",
    });

    await storePendingSubscription(prisma, {
      cancelAtPeriodEnd: true,
      currentPeriodEnd: new Date("2026-06-01T00:00:00.000Z"),
      email: EMAIL,
      status: "active",
      stripeCustomerId: "cus_second",
      stripeSubscriptionId: "sub_second",
    });

    const rows = await prisma.pendingSubscription.findMany({ where: { email: EMAIL } });
    assert.equal(rows.length, 1);
    assert.equal(rows[0]?.status, "active");
    assert.equal(rows[0]?.stripeCustomerId, "cus_second");
    assert.equal(rows[0]?.stripeSubscriptionId, "sub_second");
    assert.equal(rows[0]?.cancelAtPeriodEnd, true);
    assert.equal(rows[0]?.currentPeriodEnd?.toISOString(), "2026-06-01T00:00:00.000Z");
  });
});
