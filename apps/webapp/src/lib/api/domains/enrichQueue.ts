import type {
  EnrichQueueInitBody,
  EnrichQueueInitResponse,
  EnrichQueueNextBatchItem,
  EnrichQueuePatchBody,
} from "@bondery/schemas";
import {
  enrichQueueCountResponseSchema,
  enrichQueueInitResponseSchema,
  enrichQueueNextBatchResponseSchema,
  enrichQueueStatusCountsSchema,
} from "@bondery/schemas";
import { clientApiJson, clientApiSend } from "@/lib/api/client";
import {
  buildEnrichQueueInitPath,
  buildEnrichQueueItemPath,
  buildEnrichQueueNextBatchPath,
  buildEnrichQueuePath,
  ENRICH_QUEUE_COUNT_PATH,
  ENRICH_QUEUE_STATUS_PATH,
  type EnrichQueueStatus,
  parseEnrichQueueCount,
  parseEnrichQueueInit,
  parseEnrichQueueNextBatch,
  parseEnrichQueueStatus,
} from "@/lib/api/resources/enrichQueue";

export type { EnrichQueueStatus } from "@/lib/api/resources/enrichQueue";

export async function getEnrichQueueCount(): Promise<number> {
  const raw = await clientApiJson(ENRICH_QUEUE_COUNT_PATH, enrichQueueCountResponseSchema);
  return parseEnrichQueueCount(raw);
}

export async function getEnrichQueueStatus(): Promise<EnrichQueueStatus | null> {
  const raw = await clientApiJson(ENRICH_QUEUE_STATUS_PATH, enrichQueueStatusCountsSchema);
  return parseEnrichQueueStatus(raw);
}

export async function discardEnrichQueue(): Promise<void> {
  await clientApiSend(buildEnrichQueuePath(), {
    method: "DELETE",
  });
}

export async function initEnrichQueue(
  body?: EnrichQueueInitBody,
): Promise<EnrichQueueInitResponse> {
  const raw = await clientApiJson(buildEnrichQueueInitPath(), enrichQueueInitResponseSchema, {
    body: JSON.stringify(body ?? {}),
    headers: { "Content-Type": "application/json" },
    method: "POST",
  });
  return parseEnrichQueueInit(raw);
}

export async function fetchNextEnrichBatch(): Promise<EnrichQueueNextBatchItem[]> {
  const raw = await clientApiJson(
    buildEnrichQueueNextBatchPath(),
    enrichQueueNextBatchResponseSchema,
  );
  return parseEnrichQueueNextBatch(raw);
}

export async function patchEnrichQueueItem(
  queueItemId: string,
  body: EnrichQueuePatchBody,
): Promise<void> {
  await clientApiSend(buildEnrichQueueItemPath(queueItemId), {
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
    method: "PATCH",
  });
}
