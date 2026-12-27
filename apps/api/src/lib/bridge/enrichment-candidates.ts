/**
 * People a Bridge run may enrich although the run did not import them.
 * Reads the database only. `linkedin_enrich_queue` belongs to the Chrome extension.
 */

import { prisma } from "@bondery/db";
import { LINKEDIN_HANDLE_MAX_LENGTH } from "@bondery/schemas/bridge";

/** Wait after a failed profile, so one private or deleted profile does not use the cap each day. */
const BRIDGE_ENRICHMENT_RETRY_AFTER_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Handles of people with a LinkedIn link and no stored LinkedIn data. Newest connection first.
 *
 * A profile with no bio and no history creates no `people_linkedin` row. The run ledger is what
 * stops a second read of that profile. `runBridgeCleanup` deletes a run and its ledger after
 * 90 days, so such a profile is read again about every 90 days. The caps bound that.
 * The ledger is matched on the handle and on the person, because either can change after the run.
 *
 * The API stores canonical handles. Older rows can hold a percent-encoded handle or a company
 * URL. The enrichment write cannot find those, so they are left out here.
 */
export async function listEnrichmentCandidates(input: {
  limit: number;
  userId: string;
}): Promise<string[]> {
  if (input.limit <= 0) {
    return [];
  }
  const retryBefore = new Date(Date.now() - BRIDGE_ENRICHMENT_RETRY_AFTER_MS);

  const rows = await prisma.$queryRaw<Array<{ handle: string }>>`
    WITH settled AS MATERIALIZED (
      SELECT item.handle, item.person_id
      FROM bridge_run_items item
      JOIN bridge_runs run ON run.id = item.run_id
      WHERE run.user_id = ${input.userId}::uuid
        AND item.kind = 'enrichment'
        AND (
          item.outcome = 'enriched'
          OR (
            item.outcome = 'failed'
            AND item.created_at > (${retryBefore}::timestamptz AT TIME ZONE 'UTC')
          )
        )
    ),
    ranked AS (
      SELECT
        social.handle,
        social.connected_at,
        person.created_at,
        person.id,
        row_number() OVER (
          PARTITION BY social.handle
          ORDER BY social.connected_at DESC NULLS LAST, person.created_at DESC, person.id, social.id
        ) AS handle_rank,
        row_number() OVER (
          PARTITION BY person.id
          ORDER BY social.connected_at DESC NULLS LAST, social.id
        ) AS person_rank
      FROM people person
      JOIN people_socials social
        ON social.person_id = person.id
        AND social.user_id = person.user_id
        AND social.platform = 'linkedin'
      WHERE person.user_id = ${input.userId}::uuid
        AND person.myself IS NOT TRUE
        AND social.handle = lower(social.handle)
        AND social.handle !~ '^@|[/%[:space:]]'
        AND char_length(social.handle) BETWEEN 1 AND ${LINKEDIN_HANDLE_MAX_LENGTH}::int
        AND NOT EXISTS (
          SELECT 1 FROM people_linkedin linkedin WHERE linkedin.person_id = person.id
        )
        AND NOT EXISTS (SELECT 1 FROM settled WHERE settled.handle = social.handle)
        AND NOT EXISTS (SELECT 1 FROM settled WHERE settled.person_id = person.id)
    )
    SELECT handle
    FROM ranked
    WHERE handle_rank = 1 AND person_rank = 1
    ORDER BY connected_at DESC NULLS LAST, created_at DESC, id
    LIMIT ${input.limit}::int
  `;
  return rows.map((row) => row.handle);
}
