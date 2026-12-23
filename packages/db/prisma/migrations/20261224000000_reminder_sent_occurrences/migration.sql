-- One row per important-date occurrence that a reminder email covered (docs/adr/0043).
-- `reminder_dispatch_log` is no longer used. A later release drops it.

-- CreateTable
CREATE TABLE "reminder_sent_occurrences" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "person_id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "occurrence_date" DATE NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reminder_sent_occurrences_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "reminder_sent_occurrences_person_id_idx" ON "reminder_sent_occurrences"("person_id");

-- CreateIndex
CREATE UNIQUE INDEX "reminder_sent_occurrences_user_id_person_id_type_occurrence_key" ON "reminder_sent_occurrences"("user_id", "person_id", "type", "occurrence_date");

-- AddForeignKey
ALTER TABLE "reminder_sent_occurrences" ADD CONSTRAINT "reminder_sent_occurrences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reminder_sent_occurrences" ADD CONSTRAINT "reminder_sent_occurrences_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "people"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Users without reminders were never advanced, so their next_reminder_at_utc can be far in the
-- past. Move every user to the next local send hour, so no email goes out at deploy time.
-- The expression is inline: compute_next_reminder_at_utc comes from sql/functions.sql, which runs
-- after migrations and does not exist yet on a new database.
UPDATE "user_settings" AS us
SET "next_reminder_at_utc" = CASE
      WHEN next_local.today AT TIME ZONE next_local.zone > now()
        THEN next_local.today AT TIME ZONE next_local.zone
      ELSE (next_local.today + interval '1 day') AT TIME ZONE next_local.zone
    END
FROM (
  SELECT
    s."id",
    COALESCE(tz.name, 'UTC') AS zone,
    date_trunc('day', timezone(COALESCE(tz.name, 'UTC'), now()))
      + COALESCE(NULLIF(trim(s."reminder_send_hour"), '')::time, '08:00:00'::time) AS today
  FROM "user_settings" AS s
  LEFT JOIN pg_timezone_names AS tz ON tz.name = s."timezone"
) AS next_local
WHERE us."id" = next_local."id";
