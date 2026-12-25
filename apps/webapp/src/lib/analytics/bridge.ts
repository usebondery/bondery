import type { BridgeDownloadKind } from "@bondery/schemas/bridge";
import { captureEvent } from "./client";

export function captureBridgeDownloadClick(kind: BridgeDownloadKind): void {
  captureEvent("bridge:download_click", { kind });
}

export function captureBridgeDeviceSignOut(): void {
  captureEvent("bridge:device_sign_out", {});
}
