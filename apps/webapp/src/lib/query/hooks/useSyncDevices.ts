"use client";

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getBridgeDevices,
  getBridgeManifest,
  listBridgeRuns,
  renameBridgeDevice,
  signOutBridgeDevice,
} from "@/lib/api/domains/sync-devices";
import type { BridgeRunsPage } from "@/lib/api/resources/syncDevices";
import { invalidateBridgeDevices } from "@/lib/query/invalidation";
import { settingsKeys } from "@/lib/query/keys";
import { nextPaginatedOffset } from "@/lib/query/paginatedInfiniteQuery";

/** One history page. A month of daily runs fits in the month query below. */
const SYNC_HISTORY_PAGE_SIZE = 20;
const SYNC_MONTH_RUN_LIMIT = 200;

export function useBridgeDevicesQuery() {
  return useQuery({
    queryFn: getBridgeDevices,
    queryKey: settingsKeys.bridgeDevices(),
  });
}

export function useBridgeManifestQuery() {
  return useQuery({
    queryFn: getBridgeManifest,
    queryKey: settingsKeys.bridgeManifest(),
  });
}

export function useBridgeRunsMonthQuery(enabled: boolean) {
  return useQuery({
    enabled,
    queryFn: () => listBridgeRuns({ limit: SYNC_MONTH_RUN_LIMIT, offset: 0 }),
    queryKey: settingsKeys.bridgeRunsMonth(),
  });
}

export function useBridgeRunHistoryQuery(deviceId: string) {
  return useInfiniteQuery<BridgeRunsPage>({
    queryFn: ({ pageParam }) =>
      listBridgeRuns({
        deviceId,
        limit: SYNC_HISTORY_PAGE_SIZE,
        offset: pageParam as number,
      }),
    initialPageParam: 0,
    getNextPageParam: nextPaginatedOffset,
    queryKey: settingsKeys.bridgeRuns(deviceId),
  });
}

export function useRenameBridgeDeviceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ deviceId, name }: { deviceId: string; name: string }) =>
      renameBridgeDevice(deviceId, name),
    onSuccess: async () => {
      await invalidateBridgeDevices(queryClient);
    },
  });
}

export function useSignOutBridgeDeviceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (deviceId: string) => signOutBridgeDevice(deviceId),
    onSuccess: async () => {
      await invalidateBridgeDevices(queryClient);
    },
  });
}

export { SYNC_HISTORY_PAGE_SIZE };
