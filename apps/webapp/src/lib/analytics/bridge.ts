import { captureEvent } from "./client";

export function captureBridgeDownloadClick(platform: "macos" | "windows"): void {
  captureEvent("bridge:download_click", { platform });
}

export function captureBridgeDeviceSignOut(): void {
  captureEvent("bridge:device_sign_out", {});
}
