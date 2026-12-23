-- Create and import used to write the current time as last_interaction when nobody
-- gave a date (ADR 0045). A guess has no linked interaction, and the date sits within
-- 10 seconds of created_at. This migration sets only those rows to null.
--
-- A real date that a client stored within 10 seconds of creation, without an
-- interaction, matches the same fingerprint and is cleared too.
--
-- Plain SQL writes no `sync_change_log` row, so a phone would keep the guessed dates.
-- Each affected user needs one full bootstrap, the same way as in
-- `20261223120000_move_yearless_dates_to_1604`: move the head forward by one empty
-- sequence and set `bootstrap_floor` to the new head. Every existing cursor is then
-- below the floor. The floor equals the head, never above it, so the client
-- bootstraps once. A user with no sequence row gets one with floor and head 1.
--
-- One statement does both changes. The affected users come from the rows the update
-- returns, so they are known only for rows that moved, and a second run changes nothing.
WITH "cleared" AS (
  UPDATE "people"
  SET "last_interaction" = NULL,
      "updated_at" = CURRENT_TIMESTAMP
  WHERE "last_interaction" IS NOT NULL
    AND "last_interaction_activity_id" IS NULL
    AND ABS(EXTRACT(EPOCH FROM ("last_interaction" - "created_at"))) <= 10
  RETURNING "user_id"
)
INSERT INTO "sync_user_sequence" AS "s" ("user_id", "last_sequence", "bootstrap_floor")
SELECT DISTINCT "user_id", 1, 1
FROM "cleared"
ON CONFLICT ("user_id") DO UPDATE
SET "last_sequence" = "s"."last_sequence" + 1,
    "bootstrap_floor" = "s"."last_sequence" + 1;
