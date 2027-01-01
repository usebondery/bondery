"use client";

import type {
  AddressesWithoutPinResponse,
  AddressPinState,
  SetAddressPinRequest,
} from "@bondery/schemas";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useFeature } from "@/hooks/useFeature";
import {
  getAddressesWithoutPin,
  getAddressPinProgress,
  setAddressKept,
  setAddressPin,
} from "@/lib/api/domains/addressPins";
import { invalidateAddressPins, invalidateContactDomain } from "@/lib/query/invalidation";
import { addressPinKeys } from "@/lib/query/keys";
import { nextPaginatedOffset } from "@/lib/query/paginatedInfiniteQuery";

/** Time between two progress requests. `delayed` is slow, because the next try is minutes away. */
const PROGRESS_INTERVAL_MS: Record<AddressPinState, number | false> = {
  delayed: 60_000,
  idle: false,
  running: 4000,
};

/**
 * Progress of the map pins that the server adds in the background.
 *
 * It asks again only while the server works. An import starts it again, because it refreshes
 * every query of this feature.
 */
export function useAddressPinProgressQuery() {
  const { isAvailable } = useFeature("address-lookup");

  return useQuery({
    enabled: isAvailable,
    queryFn: getAddressPinProgress,
    queryKey: addressPinKeys.progress(),
    refetchInterval: (query) => PROGRESS_INTERVAL_MS[query.state.data?.state ?? "idle"],
    staleTime: 60_000,
  });
}

/** Saved addresses that the map service does not know. Nothing without the map service. */
export function useAddressesWithoutPinQuery(isKept: boolean) {
  const { isAvailable } = useFeature("address-lookup");

  return useInfiniteQuery<AddressesWithoutPinResponse>({
    enabled: isAvailable,
    queryFn: ({ pageParam }) => getAddressesWithoutPin({ isKept, offset: pageParam as number }),
    initialPageParam: 0,
    getNextPageParam: nextPaginatedOffset,
    queryKey: addressPinKeys.missing(isKept),
    staleTime: 2 * 60_000,
  });
}

/** How many addresses wait for a review. */
export function useAddressesWithoutPinCount(): number {
  const { data } = useAddressesWithoutPinQuery(false);
  return data?.pages[0]?.pagination.totalCount ?? 0;
}

export function useSetAddressKeptMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ addressId, isKept }: { addressId: string; isKept: boolean }) =>
      setAddressKept(addressId, isKept),
    onSuccess: async () => {
      await invalidateAddressPins(queryClient);
    },
  });
}

export function useSetAddressPinMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ addressId, place }: { addressId: string; place: SetAddressPinRequest }) =>
      setAddressPin(addressId, place),
    onSuccess: async () => {
      await Promise.all([
        invalidateAddressPins(queryClient),
        // The pin moves the contact on the map, and can set its location and time zone.
        invalidateContactDomain(queryClient),
      ]);
    },
  });
}
