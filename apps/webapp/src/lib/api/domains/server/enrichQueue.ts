import "server-only";

import { enrichQueueCountResponseSchema, enrichQueueStatusCountsSchema } from "@bondery/schemas";
import {
  ENRICH_QUEUE_COUNT_PATH,
  ENRICH_QUEUE_STATUS_PATH,
  type EnrichQueueStatus,
  parseEnrichQueueCount,
  parseEnrichQueueStatus,
} from "@/lib/api/resources/enrichQueue";
import { type ServerApiFetchOptions, serverApiJson } from "@/lib/api/server";

type ReadOptions = Pick<ServerApiFetchOptions, "cache" | "next" | "transportPolicy">;

const ENRICH_TAG = { next: { tags: ["enrich-queue"] } } satisfies ServerApiFetchOptions;

export async function getEnrichQueueCountServer(options: ReadOptions = {}): Promise<number> {
  const raw = await serverApiJson(
    ENRICH_QUEUE_COUNT_PATH,
    enrichQueueCountResponseSchema,
    undefined,
    {
      ...ENRICH_TAG,
      ...options,
    },
  );
  return parseEnrichQueueCount(raw);
}

export async function getEnrichQueueStatusServer(
  options: ReadOptions = {},
): Promise<EnrichQueueStatus | null> {
  const raw = await serverApiJson(
    ENRICH_QUEUE_STATUS_PATH,
    enrichQueueStatusCountsSchema,
    undefined,
    {
      ...ENRICH_TAG,
      ...options,
    },
  );
  return parseEnrichQueueStatus(raw);
}
