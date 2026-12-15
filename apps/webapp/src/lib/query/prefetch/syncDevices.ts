import type { QueryClient } from "@tanstack/react-query";
import { getBridgeDevicesServer } from "@/lib/api/domains/server/syncDevices";
import { settingsKeys } from "@/lib/query/keys";

export async function prefetchBridgeDevices(queryClient: QueryClient): Promise<void> {
  await queryClient.prefetchQuery({
    queryFn: () => getBridgeDevicesServer(),
    queryKey: settingsKeys.bridgeDevices(),
  });
}
