import "server-only";

import type { BridgeDeviceListItem } from "@bondery/schemas/bridge";
import { BRIDGE_DEVICES_PATH, parseBridgeDevices } from "@/lib/api/resources/syncDevices";
import { type ServerApiFetchOptions, serverApiJson } from "@/lib/api/server";

type ReadOptions = Pick<ServerApiFetchOptions, "cache" | "next" | "transportPolicy">;

const DEFAULT_OPTIONS: ServerApiFetchOptions = {
  cache: "no-store",
};

export async function getBridgeDevicesServer(
  options: ReadOptions = {},
): Promise<BridgeDeviceListItem[]> {
  const raw = await serverApiJson<{ devices?: BridgeDeviceListItem[] }>(
    BRIDGE_DEVICES_PATH,
    undefined,
    {
      ...DEFAULT_OPTIONS,
      ...options,
    },
  );
  return parseBridgeDevices(raw);
}
