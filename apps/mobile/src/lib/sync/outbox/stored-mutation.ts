import { parseBoundary, parseJson } from "@bondery/helpers/boundary";
import { type SyncMutation, syncMutationSchema } from "@bondery/schemas/sync";
import { z } from "zod";
import { normalizeSyncDatetime } from "../sync-datetime";

type PendingMutationRow = {
  base_updated_at: string | null;
  client_sequence: number;
  entity_id: string | null;
  id: string;
  mutation_type: string;
  payload_json: string;
};

/**
 * Reads a queued change, or gives `null` when the API cannot accept it. The API checks a push with
 * the same schema and refuses all of it for one bad change, so a bad change must not join a push.
 */
function parseStoredMutation(row: PendingMutationRow): SyncMutation | null {
  const baseUpdatedAt = normalizeSyncDatetime(row.base_updated_at);
  try {
    return parseBoundary(
      {
        clientSequence: row.client_sequence,
        id: row.id,
        payload: parseJson(row.payload_json, z.record(z.string(), z.unknown()), "queued payload"),
        type: row.mutation_type,
        ...(baseUpdatedAt ? { baseUpdatedAt } : {}),
        ...(row.entity_id ? { entityId: row.entity_id } : {}),
      },
      syncMutationSchema,
      "queued change",
    );
  } catch {
    return null;
  }
}

export type { PendingMutationRow };
export { parseStoredMutation };
