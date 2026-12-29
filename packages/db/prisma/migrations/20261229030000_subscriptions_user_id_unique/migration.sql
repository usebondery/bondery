-- One subscription row for each user. Rows mirror Stripe.
-- Keep the row that gives access: active or canceling, then past_due, then the rest.
-- After that the latest current_period_end (nulls last),
-- then the latest updated_at.

DELETE FROM "subscriptions"
WHERE "id" IN (
  SELECT "id"
  FROM (
    SELECT
      "id",
      ROW_NUMBER() OVER (
        PARTITION BY "user_id"
        ORDER BY
          CASE
            WHEN "status" IN ('active', 'canceling') THEN 0
            WHEN "status" = 'past_due' THEN 1
            ELSE 2
          END,
          "current_period_end" DESC NULLS LAST,
          "updated_at" DESC,
          "id" DESC
      ) AS "position"
    FROM "subscriptions"
  ) AS "ranked"
  WHERE "ranked"."position" > 1
);

CREATE UNIQUE INDEX "subscriptions_user_id_key" ON "subscriptions"("user_id");
