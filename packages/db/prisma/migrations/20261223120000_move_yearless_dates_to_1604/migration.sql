-- A date without a year now carries year 1604, not 1904 (ADR 0042).
--
-- Every stored 1904 is a placeholder, because no client could store it as anything else. Year 1604
-- is a leap year, so 29 February stays valid. Users who already hold 1604 rows need no change:
-- those rows were meant to have no year, and they are correct now.
--
-- Plain SQL writes no `sync_change_log` row, so a phone would keep its 1904 rows. Each affected
-- user needs one full bootstrap, the same way as in `20261127130000_add_sync_bootstrap_floor`:
-- move the head forward by one empty sequence and set `bootstrap_floor` to the new head. Every
-- existing cursor is then below the floor. The floor equals the head, never above it, so the
-- client bootstraps once. A user with no sequence row gets one with floor and head 1.
--
-- One statement does both changes. The affected users come from the rows the update returns, so
-- they are known only for rows that moved, and a second run changes nothing.
WITH "moved" AS (
  UPDATE "people_important_dates"
  SET "date" = make_date(
        1604,
        EXTRACT(MONTH FROM "date")::integer,
        EXTRACT(DAY FROM "date")::integer
      ),
      "updated_at" = CURRENT_TIMESTAMP
  WHERE "date" >= DATE '1904-01-01' AND "date" < DATE '1905-01-01'
  RETURNING "user_id"
)
INSERT INTO "sync_user_sequence" AS "s" ("user_id", "last_sequence", "bootstrap_floor")
SELECT DISTINCT "user_id", 1, 1
FROM "moved"
ON CONFLICT ("user_id") DO UPDATE
SET "last_sequence" = "s"."last_sequence" + 1,
    "bootstrap_floor" = "s"."last_sequence" + 1;
