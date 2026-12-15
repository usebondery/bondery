import { API_ROUTES } from "@bondery/helpers/globals/paths";
import type { PaginationMeta } from "@bondery/schemas";
import type { BridgeDeviceListItem, BridgeRunListItem } from "@bondery/schemas/bridge";

const BRIDGE_DEVICES_PATH = `${API_ROUTES.ME}/bridge/devices`;
const BRIDGE_MANIFEST_PATH = `${API_ROUTES.BRIDGE}/manifest`;
const BRIDGE_RUNS_PATH = `${API_ROUTES.ME}/bridge/runs`;

interface BridgeRunsPage {
  pagination: PaginationMeta;
  runs: BridgeRunListItem[];
}

function bridgeDevicePath(deviceId: string): string {
  return `${BRIDGE_DEVICES_PATH}/${deviceId}`;
}

function bridgeRunsPath(query: { deviceId?: string; limit: number; offset: number }): string {
  const params = new URLSearchParams();
  if (query.deviceId) {
    params.set("device_id", query.deviceId);
  }
  params.set("limit", String(query.limit));
  params.set("offset", String(query.offset));
  return `${BRIDGE_RUNS_PATH}?${params.toString()}`;
}

function parseBridgeDevices(raw: { devices?: BridgeDeviceListItem[] }): BridgeDeviceListItem[] {
  return raw.devices ?? [];
}

export type { BridgeRunsPage };
export {
  BRIDGE_DEVICES_PATH,
  BRIDGE_MANIFEST_PATH,
  bridgeDevicePath,
  bridgeRunsPath,
  parseBridgeDevices,
};
