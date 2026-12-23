-- Canonical social handles for linkedin, instagram, and facebook.
-- Percent-encoded rows stay unchanged. Invalid rows stay unchanged.
-- No unique index in this migration.
-- The SQL helpers are dropped at the end: @bondery/helpers canonicalSocialHandle is the only lasting definition.
-- Postgres 17 has no uuidv7(); this helper matches the repo UUIDv7 convention.

CREATE OR REPLACE FUNCTION canonical_social_uuid_v7()
RETURNS uuid
LANGUAGE plpgsql
VOLATILE
AS $$
DECLARE
  bytes bytea;
BEGIN
  bytes := uuid_send(gen_random_uuid());
  bytes := overlay(
    bytes
    PLACING substring(int8send((extract(epoch FROM clock_timestamp()) * 1000)::bigint) FROM 3 FOR 6)
    FROM 1 FOR 6
  );
  bytes := set_byte(bytes, 6, (get_byte(bytes, 6) & 15) | 112);
  bytes := set_byte(bytes, 8, (get_byte(bytes, 8) & 63) | 128);
  RETURN encode(bytes, 'hex')::uuid;
END;
$$;

CREATE OR REPLACE FUNCTION canonical_social_handle(p_platform text, p_input text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  trimmed text;
  parsed_path text;
  slug text;
  first_segment text;
  query_id text;
BEGIN
  IF p_input IS NULL THEN
    RETURN NULL;
  END IF;

  trimmed := btrim(p_input);
  IF trimmed = '' THEN
    RETURN NULL;
  END IF;

  IF position('%' IN trimmed) > 0 THEN
    RETURN NULL;
  END IF;

  IF p_platform = 'linkedin' THEN
    IF trimmed ~* 'linkedin\.com/(company|school|showcase|organization)/' THEN
      RETURN NULL;
    END IF;
    IF trimmed ~* '/in/([^/?#]+)' THEN
      slug := (regexp_match(trimmed, '/in/([^/?#]+)', 'i'))[1];
    ELSIF trimmed !~ '[/:]' THEN
      slug := regexp_replace(trimmed, '^@+', '');
    ELSE
      RETURN NULL;
    END IF;
    slug := lower(normalize(btrim(slug), NFC));
    IF slug = '' OR position('/' IN slug) > 0 THEN
      RETURN NULL;
    END IF;
    RETURN slug;
  END IF;

  IF p_platform = 'instagram' THEN
    IF trimmed ~* 'instagram\.com' THEN
      parsed_path := regexp_replace(trimmed, '^https?://', '', 'i');
      parsed_path := regexp_replace(parsed_path, '^[^/]+/', '');
      parsed_path := split_part(split_part(parsed_path, '?', 1), '#', 1);
      first_segment := lower(normalize(btrim(split_part(parsed_path, '/', 1)), NFC));
    ELSE
      first_segment := lower(normalize(regexp_replace(trimmed, '^@+', ''), NFC));
    END IF;
    IF first_segment = '' OR first_segment IN ('p', 'reel', 'reels', 'stories', 'explore', 'accounts') THEN
      RETURN NULL;
    END IF;
    RETURN first_segment;
  END IF;

  IF p_platform = 'facebook' THEN
    IF trimmed ~* '(facebook\.com|fb\.com)/profile\.php' THEN
      query_id := (regexp_match(trimmed, '[?&]id=([0-9]+)', 'i'))[1];
      RETURN query_id;
    END IF;
    IF trimmed ~* '(facebook\.com|fb\.com)/people/[^/]+/([0-9]+)' THEN
      RETURN (regexp_match(trimmed, '/people/[^/]+/([0-9]+)', 'i'))[1];
    END IF;
    IF trimmed ~* '(facebook\.com|fb\.com)' THEN
      parsed_path := regexp_replace(trimmed, '^https?://', '', 'i');
      parsed_path := regexp_replace(parsed_path, '^[^/]+/', '');
      parsed_path := split_part(split_part(parsed_path, '?', 1), '#', 1);
      first_segment := lower(normalize(btrim(split_part(parsed_path, '/', 1)), NFC));
    ELSE
      first_segment := lower(normalize(regexp_replace(trimmed, '^@+', ''), NFC));
    END IF;
    IF first_segment = '' OR first_segment IN ('pages', 'groups', 'events', 'watch', 'share', 'profile.php') THEN
      RETURN NULL;
    END IF;
    RETURN first_segment;
  END IF;

  RETURN trimmed;
END;
$$;

DO $$
DECLARE
  rewritten integer := 0;
  same_person_deleted integer := 0;
  recommendations_created integer := 0;
  left_percent integer := 0;
  left_invalid integer := 0;
BEGIN
  SELECT count(*) INTO left_percent
  FROM people_socials
  WHERE platform IN ('linkedin', 'instagram', 'facebook')
    AND position('%' IN handle) > 0;

  SELECT count(*) INTO left_invalid
  FROM people_socials
  WHERE platform IN ('linkedin', 'instagram', 'facebook')
    AND position('%' IN handle) = 0
    AND canonical_social_handle(platform, handle) IS NULL;

  UPDATE people_socials
  SET handle = canonical_social_handle(platform, handle),
      updated_at = CURRENT_TIMESTAMP
  WHERE platform IN ('linkedin', 'instagram', 'facebook')
    AND position('%' IN handle) = 0
    AND canonical_social_handle(platform, handle) IS NOT NULL
    AND handle IS DISTINCT FROM canonical_social_handle(platform, handle);

  GET DIAGNOSTICS rewritten = ROW_COUNT;

  WITH ranked AS (
    SELECT
      id,
      row_number() OVER (
        PARTITION BY user_id, platform, handle, person_id
        ORDER BY created_at ASC, id ASC
      ) AS rank
    FROM people_socials
    WHERE platform IN ('linkedin', 'instagram', 'facebook')
  ),
  deleted AS (
    DELETE FROM people_socials
    WHERE id IN (SELECT id FROM ranked WHERE rank > 1)
    RETURNING id
  )
  SELECT count(*) INTO same_person_deleted FROM deleted;

  WITH pairs AS (
    SELECT DISTINCT
      a.user_id,
      CASE WHEN a.person_id < b.person_id THEN a.person_id ELSE b.person_id END AS left_person_id,
      CASE WHEN a.person_id < b.person_id THEN b.person_id ELSE a.person_id END AS right_person_id,
      CASE a.platform
        WHEN 'linkedin' THEN 'same_linkedin_handle'
        WHEN 'instagram' THEN 'same_instagram_handle'
        ELSE 'same_facebook_handle'
      END AS reason
    FROM people_socials a
    JOIN people_socials b
      ON a.user_id = b.user_id
     AND a.platform = b.platform
     AND a.handle = b.handle
     AND a.person_id <> b.person_id
    WHERE a.platform IN ('linkedin', 'instagram', 'facebook')
  ),
  inserted AS (
    INSERT INTO people_merge_recommendations (
      id,
      user_id,
      left_person_id,
      right_person_id,
      score,
      reasons,
      algorithm_version,
      is_declined,
      created_at,
      updated_at
    )
    SELECT
      canonical_social_uuid_v7(),
      pairs.user_id,
      pairs.left_person_id,
      pairs.right_person_id,
      1,
      ARRAY[pairs.reason],
      'v1',
      false,
      CURRENT_TIMESTAMP,
      CURRENT_TIMESTAMP
    FROM pairs
    WHERE NOT EXISTS (
      SELECT 1
      FROM people_merge_recommendations existing
      WHERE existing.user_id = pairs.user_id
        AND (
          (existing.left_person_id = pairs.left_person_id AND existing.right_person_id = pairs.right_person_id)
          OR
          (existing.left_person_id = pairs.right_person_id AND existing.right_person_id = pairs.left_person_id)
        )
    )
    RETURNING id
  )
  SELECT count(*) INTO recommendations_created FROM inserted;

  RAISE NOTICE 'canonical social handles: rewritten=%, same_person_deleted=%, merge_recommendations_created=%, left_percent=%, left_invalid=%',
    rewritten, same_person_deleted, recommendations_created, left_percent, left_invalid;
END;
$$;

DROP FUNCTION canonical_social_uuid_v7();
DROP FUNCTION canonical_social_handle(text, text);
