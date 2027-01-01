import { API_ROUTES } from "@bondery/helpers/globals/paths";
import type { MergeRecommendation, RefreshMergeRecommendationsResponse } from "@bondery/schemas";
import {
  mergeRecommendationsCountResponseSchema,
  mergeRecommendationsResponseSchema,
  refreshMergeRecommendationsResponseSchema,
} from "@bondery/schemas";
import { clientApiJson, clientApiSend } from "@/lib/api/client";
import {
  buildMergeRecommendationsPath,
  MERGE_RECOMMENDATIONS_COUNT_PATH,
  type MergeRecommendationsParams,
  parseMergeRecommendations,
  parseMergeRecommendationsCount,
} from "@/lib/api/resources/mergeRecommendations";

export type { MergeRecommendationsParams } from "@/lib/api/resources/mergeRecommendations";

export async function getMergeRecommendations(
  params?: MergeRecommendationsParams,
): Promise<MergeRecommendation[]> {
  const raw = await clientApiJson(
    buildMergeRecommendationsPath(params),
    mergeRecommendationsResponseSchema,
  );
  return parseMergeRecommendations(raw);
}

export async function getMergeRecommendationsCount(): Promise<number> {
  const raw = await clientApiJson(
    MERGE_RECOMMENDATIONS_COUNT_PATH,
    mergeRecommendationsCountResponseSchema,
  );
  return parseMergeRecommendationsCount(raw);
}

export async function refreshMergeRecommendations(): Promise<RefreshMergeRecommendationsResponse> {
  return clientApiJson(
    API_ROUTES.CONTACTS_MERGE_RECOMMENDATIONS_REFRESH,
    refreshMergeRecommendationsResponseSchema,
    { method: "POST" },
  );
}

export async function restoreMergeRecommendation(recommendationId: string): Promise<void> {
  await clientApiSend(`${API_ROUTES.CONTACTS_MERGE_RECOMMENDATIONS}/${recommendationId}/restore`, {
    method: "PATCH",
  });
}

export async function declineMergeRecommendation(recommendationId: string): Promise<void> {
  await clientApiSend(`${API_ROUTES.CONTACTS_MERGE_RECOMMENDATIONS}/${recommendationId}/decline`, {
    method: "PATCH",
  });
}
