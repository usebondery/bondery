import type { AddressPinProgress } from "@bondery/schemas";
import { isMapsConfigured } from "../../../lib/integrations/mapy-client.js";
import type { DomainContext } from "../../_shared/context.js";
import { domainDb } from "../../_shared/domain-db.js";
import { RUN_PAUSE_SECONDS } from "./queue.js";

type ProgressRow = {
  found: number;
  is_delayed: boolean;
  is_recent: boolean;
  not_found: number;
  pending: number;
  total: number;
};

const NOTHING_TO_DO: AddressPinProgress = {
  completedCount: 0,
  foundCount: 0,
  notFoundCount: 0,
  state: "idle",
  totalCount: 0,
};

/** Progress of the newest run of map pin lookups. */
export async function getAddressPinProgress(ctx: DomainContext): Promise<AddressPinProgress> {
  if (!isMapsConfigured()) {
    return NOTHING_TO_DO;
  }
  const [row] = await domainDb(ctx).$queryRaw<ProgressRow[]>`
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE status = 'pending')::int AS pending,
      COUNT(*) FILTER (WHERE status = 'found')::int AS found,
      COUNT(*) FILTER (WHERE status IN ('not_found', 'kept'))::int AS not_found,
      COALESCE(BOOL_OR(status = 'pending' AND failed_at IS NOT NULL), FALSE) AS is_delayed,
      COALESCE(
        MAX(GREATEST(created_at, finished_at)) > NOW() - make_interval(secs => ${RUN_PAUSE_SECONDS}),
        FALSE
      ) AS is_recent
    FROM address_geocode_queue
    WHERE user_id = ${ctx.user.id}::uuid
      AND run_id = (
        SELECT run_id FROM address_geocode_queue
        WHERE user_id = ${ctx.user.id}::uuid
        ORDER BY created_at DESC, address_id DESC
        LIMIT 1
      )
  `;
  if (!row || row.total === 0) {
    return NOTHING_TO_DO;
  }

  const resolveState = (): AddressPinProgress["state"] => {
    if (row.pending > 0) {
      return row.is_delayed ? "delayed" : "running";
    }
    // Two requests of one import can have a pause between them. The run ends after that pause.
    return row.is_recent ? "running" : "idle";
  };
  return {
    completedCount: row.total - row.pending,
    foundCount: row.found,
    notFoundCount: row.not_found,
    state: resolveState(),
    totalCount: row.total,
  };
}
