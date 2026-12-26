import type { BridgeDeviceListItem, BridgeManifest } from "@bondery/schemas/bridge";
import { clientApiJson, clientApiJsonOrNull } from "@/lib/api/client";
import {
  BRIDGE_DEVICES_PATH,
  BRIDGE_MANIFEST_PATH,
  type BridgeRunsPage,
  bridgeDevicePath,
  bridgeRunsPath,
  parseBridgeDevices,
} from "@/lib/api/resources/syncDevices";

export async function getBridgeDevices(): Promise<BridgeDeviceListItem[]> {
  const raw = await clientApiJson<{ devices?: BridgeDeviceListItem[] }>(BRIDGE_DEVICES_PATH);
  return parseBridgeDevices(raw);
}

/** Null when the manifest cannot be read. Callers show the load error. */
export async function getBridgeManifest(): Promise<BridgeManifest | null> {
  return clientApiJsonOrNull<BridgeManifest>(BRIDGE_MANIFEST_PATH);
}

export async function listBridgeRuns(query: {
  deviceId?: string;
  limit: number;
  offset: number;
}): Promise<BridgeRunsPage> {
  return clientApiJson<BridgeRunsPage>(bridgeRunsPath(query));
}

export async function renameBridgeDevice(deviceId: string, name: string): Promise<void> {
  await clientApiJson(bridgeDevicePath(deviceId), {
    body: JSON.stringify({ name }),
    headers: { "Content-Type": "application/json" },
    method: "PATCH",
  });
}

export async function signOutBridgeDevice(deviceId: string): Promise<void> {
  await clientApiJson(`${bridgeDevicePath(deviceId)}/sign-out`, { method: "POST" });
}
