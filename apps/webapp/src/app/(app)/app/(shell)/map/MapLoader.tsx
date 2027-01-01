import type { AddressesWithoutPinResponse, AddressPinProgress } from "@bondery/schemas";
import type { InfiniteData } from "@tanstack/react-query";
import { AddressPinMapCard } from "@/components/address-pins/AddressPinMapCard";
import { getQueryClient } from "@/lib/query/client";
import { addressPinKeys } from "@/lib/query/keys";
import { prefetchAddressesWithoutPin, prefetchAddressPinProgress } from "@/lib/query/prefetch";
import { MapClient } from "./MapClient";
import type { MapView } from "./utils/types";

/**
 * Loads the first numbers of the card above the map, so the card does not push the map down later.
 *
 * They go to the card as props, not through a `HydrationBoundary`. The shell uses the same queries
 * and can create them before this page hydrates. The boundary then sets their data too late for
 * the first render, which must match the server.
 */
export async function MapLoader({ view }: { view: MapView }) {
  const queryClient = getQueryClient();

  await Promise.all([
    prefetchAddressesWithoutPin(queryClient),
    prefetchAddressPinProgress(queryClient),
  ]);
  const progress = queryClient.getQueryData<AddressPinProgress>(addressPinKeys.progress());
  const missing = queryClient.getQueryData<InfiniteData<AddressesWithoutPinResponse>>(
    addressPinKeys.missing(false),
  );

  return (
    <MapClient
      addressPinCard={
        <AddressPinMapCard
          initialMissingCount={missing?.pages[0]?.pagination.totalCount ?? 0}
          initialWaitingCount={progress ? progress.totalCount - progress.completedCount : 0}
        />
      }
      view={view}
    />
  );
}
