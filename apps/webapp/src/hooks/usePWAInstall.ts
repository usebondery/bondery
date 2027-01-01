"use client";

import { useSyncExternalStore } from "react";
import {
  hasInstallPrompt,
  isAppInstalled,
  showInstallPrompt,
  subscribeToInstallState,
  supportsInstallPrompt,
} from "@/lib/pwa/installPrompt";

interface UsePWAInstallResult {
  /** True when `install` can open the dialog of the browser right now. */
  hasPrompt: boolean;
  /** Opens the install dialog of the browser. `false` when the browser did not offer one. */
  install: () => Promise<boolean>;
  /** True in the installed app, and in a browser that installed it before. */
  isInstalled: boolean;
  /** True in a Chromium browser, on a computer or on Android. */
  supportsPrompt: boolean;
}

const onServer = () => false;

/** Install state of the web app. `INSTALL_PROMPT_SCRIPT` in the root layout collects it. */
export function usePWAInstall(): UsePWAInstallResult {
  const hasPrompt = useSyncExternalStore(subscribeToInstallState, hasInstallPrompt, onServer);
  const isInstalled = useSyncExternalStore(subscribeToInstallState, isAppInstalled, onServer);
  const supportsPrompt = useSyncExternalStore(
    subscribeToInstallState,
    supportsInstallPrompt,
    onServer,
  );

  return { hasPrompt, install: showInstallPrompt, isInstalled, supportsPrompt };
}
