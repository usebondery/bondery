import type { UseOSReturnValue } from "@mantine/hooks";

export type InstallPlatform = "android" | "desktop" | "ios";

/** Which install guide to show. `ios` includes the iPad. Every other system is a computer. */
export function resolveInstallPlatform(os: UseOSReturnValue): InstallPlatform {
  return os === "android" || os === "ios" ? os : "desktop";
}

/**
 * Whether the guide has an Install button. On a computer the button also helps without a prompt,
 * because it then explains the browser menu. A phone shows those steps in the dialog instead.
 */
export function hasInstallButton({
  hasPrompt,
  platform,
  supportsPrompt,
}: {
  hasPrompt: boolean;
  platform: InstallPlatform;
  supportsPrompt: boolean;
}): boolean {
  return platform === "desktop" ? supportsPrompt : hasPrompt;
}
