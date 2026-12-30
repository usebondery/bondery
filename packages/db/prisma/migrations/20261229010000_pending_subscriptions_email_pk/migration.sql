-- Prisma keys pending_subscriptions on email. The live primary key is still
-- stripe_subscription_id, so an upsert on email fails with 42P10.
-- Keep the newest row for each email, then move the primary key to email.

DELETE FROM "pending_subscriptions"
WHERE "stripe_subscription_id" IN (
  SELECT "stripe_subscription_id"
  FROM (
    SELECT
      "stripe_subscription_id",
      ROW_NUMBER() OVER (
        PARTITION BY "email"
        ORDER BY "updated_at" DESC, "stripe_subscription_id" DESC
      ) AS "position"
    FROM "pending_subscriptions"
  ) AS "ranked"
  WHERE "ranked"."position" > 1
);

ALTER TABLE "pending_subscriptions" DROP CONSTRAINT "pending_subscriptions_pkey";

ALTER TABLE "pending_subscriptions" ADD CONSTRAINT "pending_subscriptions_pkey" PRIMARY KEY ("email");
