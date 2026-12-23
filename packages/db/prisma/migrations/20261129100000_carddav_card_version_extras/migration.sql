-- A device PUT merges the card extras as one field group against the version the device last saw,
-- so each version keeps its extras next to its projection. Rows written before this column hold
-- NULL, which means the extras of that version are unknown.
ALTER TABLE "carddav_card_versions" ADD COLUMN "extras" JSONB;
