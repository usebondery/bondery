"use client";

import { useAddressesWithoutPinCount } from "@/lib/query/hooks/useAddressPins";
import { useEnrichQueueCountQuery } from "@/lib/query/hooks/useEnrichQueue";
import { useMergeRecommendationsCountQuery } from "@/lib/query/hooks/useMergeRecommendations";

/** Sidebar badge: Fix & merge has duplicates, contacts to enrich, or addresses without a pin. */
export function useContactsAttentionBadge(): boolean {
  const mergeCount = useMergeRecommendationsCountQuery();
  const enrichCount = useEnrichQueueCountQuery();
  const addressCount = useAddressesWithoutPinCount();

  return (mergeCount.data ?? 0) > 0 || (enrichCount.data ?? 0) > 0 || addressCount > 0;
}
