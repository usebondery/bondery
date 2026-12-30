"use client";

import { useOs } from "@mantine/hooks";
import { type InstallPlatform, resolveInstallPlatform } from "@/lib/pwa/installPlatform";

/** The device to show the install guide for. The server and the first render say `desktop`. */
export function useInstallPlatform(): InstallPlatform {
  return resolveInstallPlatform(useOs());
}
