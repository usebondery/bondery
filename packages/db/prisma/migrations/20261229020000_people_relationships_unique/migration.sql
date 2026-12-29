-- One relationship of each type between the same two contacts of one user.
-- Keep the oldest row, then add the unique constraint.

DELETE FROM "people_relationships"
WHERE "id" IN (
  SELECT "id"
  FROM (
    SELECT
      "id",
      ROW_NUMBER() OVER (
        PARTITION BY "user_id", "source_person_id", "target_person_id", "relationship_type"
        ORDER BY "created_at" ASC, "id" ASC
      ) AS "position"
    FROM "people_relationships"
  ) AS "ranked"
  WHERE "ranked"."position" > 1
);

CREATE UNIQUE INDEX "people_relationships_user_id_source_person_id_target_person_key" ON "people_relationships"("user_id", "source_person_id", "target_person_id", "relationship_type");
