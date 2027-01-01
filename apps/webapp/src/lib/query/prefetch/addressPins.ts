import type { QueryClient } from "@tanstack/react-query";
import {
  getAddressesWithoutPinServer,
  getAddressPinProgressServer,
} from "@/lib/api/domains/server/addressPins";
import { isDeploymentFeatureAvailable } from "@/lib/platform/deploymentFeatures.server";
import { addressPinKeys } from "@/lib/query/keys";
import { nextPaginatedOffset } from "@/lib/query/paginatedInfiniteQuery";

export async function prefetchAddressesWithoutPin(queryClient: QueryClient): Promise<void> {
  if (!(await isDeploymentFeatureAvailable("address-lookup"))) {
    return;
  }
  await queryClient.prefetchInfiniteQuery({
    getNextPageParam: nextPaginatedOffset,
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      getAddressesWithoutPinServer({ isKept: false, offset: pageParam as number }),
    queryKey: addressPinKeys.missing(false),
  });
}

export async function prefetchAddressPinProgress(queryClient: QueryClient): Promise<void> {
  if (!(await isDeploymentFeatureAvailable("address-lookup"))) {
    return;
  }
  await queryClient.prefetchQuery({
    queryFn: getAddressPinProgressServer,
    queryKey: addressPinKeys.progress(),
  });
}
