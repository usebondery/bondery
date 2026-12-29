-- One LinkedIn enrich queue row for each contact of one user.
-- Keep the newest row.

DELETE FROM "linkedin_enrich_queue"
WHERE "id" IN (
  SELECT "id"
  FROM (
    SELECT
      "id",
      ROW_NUMBER() OVER (
        PARTITION BY "user_id", "person_id"
        ORDER BY "updated_at" DESC, "created_at" DESC, "id" DESC
      ) AS "position"
    FROM "linkedin_enrich_queue"
  ) AS "ranked"
  WHERE "ranked"."position" > 1
);

CREATE UNIQUE INDEX "linkedin_enrich_queue_user_id_person_id_key" ON "linkedin_enrich_queue"("user_id", "person_id");
