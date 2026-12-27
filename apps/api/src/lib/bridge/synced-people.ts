/**
 * People that Bridge runs added or read, newest first. Reads the run ledger.
 * `runBridgeCleanup` deletes a run and its ledger after 90 days, so the list covers that time.
 */

import { Prisma, prisma } from "@bondery/db";
import type { BridgeSyncedPerson } from "@bondery/schemas/bridge";
import {
  buildPaginatedResponse,
  buildPaginationMeta,
  normalizeSearch,
  type PaginationMeta,
} from "../data/pagination.js";
import { PEOPLE_SEARCH_WORD_SIMILARITY_THRESHOLD } from "../data/search-prisma.js";
import { resolveContactAvatarUrl } from "../storage/avatar-urls.js";

/** Every match. The page limit applies after the sort by time. */
const ALL_MATCHES = 2_147_483_647;

type SyncedPersonRow = {
  added: boolean;
  avatarUpdatedAt: Date | null;
  firstName: string;
  hasAvatar: boolean;
  headline: string | null;
  id: string;
  lastName: string | null;
  profileOutcome: string | null;
  syncedAt: Date;
};

/**
 * One row for each person of this user in the ledger.
 *
 * A merge deletes one person and moves the LinkedIn link to the other. The ledger still names
 * the deleted person, so the handle then finds the one that is left. A deleted person with no
 * such link is left out.
 */
function syncedPeople(userId: string, search: string | null): Prisma.Sql {
  const matches = search
    ? Prisma.sql`WHERE person.id IN (
        SELECT found.id FROM search_people_ids(
          ${userId}::uuid,
          ${search},
          p_threshold => ${PEOPLE_SEARCH_WORD_SIMILARITY_THRESHOLD}::real,
          p_limit => ${ALL_MATCHES}::int
        ) found
      )`
    : Prisma.empty;
  return Prisma.sql`
    WITH ledger AS (
      SELECT
        COALESCE(named.id, linked.person_id) AS person_id,
        item.kind,
        item.outcome,
        item.created_at
      FROM bridge_runs run
      JOIN bridge_run_items item ON item.run_id = run.id
      LEFT JOIN people named ON named.id = item.person_id AND named.user_id = run.user_id
      LEFT JOIN LATERAL (
        SELECT social.person_id
        FROM people_socials social
        WHERE named.id IS NULL
          AND social.user_id = run.user_id
          AND social.platform = 'linkedin'
          AND social.handle = item.handle
        ORDER BY social.person_id
        LIMIT 1
      ) linked ON TRUE
      WHERE run.user_id = ${userId}::uuid
        AND NOT (item.kind = 'connection' AND item.outcome = 'failed')
    ),
    synced AS (
      SELECT
        person_id,
        max(created_at) AS synced_at,
        bool_or(kind = 'connection' AND outcome = 'created') AS added,
        (array_agg(outcome ORDER BY created_at DESC) FILTER (WHERE kind = 'enrichment'))[1]
          AS profile_outcome
      FROM ledger
      WHERE person_id IS NOT NULL
      GROUP BY person_id
    ),
    listed AS (
      SELECT
        person.id,
        person.first_name AS "firstName",
        person.last_name AS "lastName",
        person.headline,
        person.has_avatar AS "hasAvatar",
        person.avatar_updated_at AS "avatarUpdatedAt",
        synced.added,
        synced.profile_outcome AS "profileOutcome",
        synced.synced_at AS "syncedAt"
      FROM synced
      JOIN people person ON person.id = synced.person_id
      ${matches}
    )
  `;
}

function toSyncedPerson(userId: string, row: SyncedPersonRow): BridgeSyncedPerson {
  let profile: BridgeSyncedPerson["profile"] = null;
  if (row.profileOutcome !== null) {
    profile = row.profileOutcome === "enriched" ? "saved" : "failed";
  }
  return {
    added: row.added,
    avatar: resolveContactAvatarUrl(userId, row),
    firstName: row.firstName,
    headline: row.headline,
    id: row.id,
    lastName: row.lastName,
    profile,
    syncedAt: row.syncedAt.toISOString(),
  };
}

/** People the Bridge synced for this user, on any of their computers. Newest first, then `id`. */
export async function listBridgeSyncedPeople(input: {
  limit: number;
  offset: number;
  search?: string;
  userId: string;
}): Promise<{ pagination: PaginationMeta; people: BridgeSyncedPerson[] }> {
  const search = normalizeSearch(input.search);
  const source = syncedPeople(input.userId, search);
  const [rows, counts] = await Promise.all([
    prisma.$queryRaw<SyncedPersonRow[]>`
      ${source}
      SELECT * FROM listed
      ORDER BY "syncedAt" DESC, id
      LIMIT ${input.limit}::int OFFSET ${input.offset}::int
    `,
    prisma.$queryRaw<Array<{ count: number }>>`
      ${source}
      SELECT count(*)::int AS count FROM listed
    `,
  ]);
  const people = rows.map((row) => toSyncedPerson(input.userId, row));
  return buildPaginatedResponse(
    "people",
    people,
    buildPaginationMeta({
      itemCount: people.length,
      limit: input.limit,
      offset: input.offset,
      search,
      sort: "syncedAtDesc",
      totalCount: counts[0]?.count ?? 0,
    }),
  );
}
