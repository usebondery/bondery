import type { QueryClient } from "@tanstack/react-query";
import { getCarddavSettingsServer } from "@/lib/api/domains/server/carddav";
import { settingsKeys } from "@/lib/query/keys";

/** Fills the cache the CardDAV tile reads, so the tile renders with the other app tiles. */
export async function prefetchCarddav(queryClient: QueryClient): Promise<void> {
  await queryClient.prefetchQuery({
    queryFn: () => getCarddavSettingsServer(),
    queryKey: settingsKeys.carddav(),
  });
}
