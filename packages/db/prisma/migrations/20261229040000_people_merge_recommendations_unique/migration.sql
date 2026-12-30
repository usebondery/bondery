-- One merge recommendation for each contact pair of one user.
-- If any duplicate is declined, the row that stays must be declined.

DELETE FROM "people_merge_recommendations"
WHERE "id" IN (
  SELECT "id"
  FROM (
    SELECT
      "id",
      ROW_NUMBER() OVER (
        PARTITION BY "user_id", "left_person_id", "right_person_id"
        ORDER BY "is_declined" DESC, "created_at" ASC, "id" ASC
      ) AS "position"
    FROM "people_merge_recommendations"
  ) AS "ranked"
  WHERE "ranked"."position" > 1
);

CREATE UNIQUE INDEX "people_merge_recommendations_user_id_left_person_id_right_p_key" ON "people_merge_recommendations"("user_id", "left_person_id", "right_person_id");
