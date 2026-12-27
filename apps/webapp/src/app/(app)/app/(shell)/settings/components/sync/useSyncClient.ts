"use client";

import { useCallback, useSyncExternalStore } from "react";
import { type DesktopOs, detectDesktopOs } from "./sync-presentation";

const serverNow: Date | null = null;
let clientNow: Date | null = null;

function subscribeNothing(): () => void {
  return () => {
    // The clock does not tick. One browser snapshot is enough for this page.
  };
}

function readClientNow(): Date | null {
  clientNow ??= new Date();
  return clientNow;
}

function readServerNow(): Date | null {
  return serverNow;
}

/** Clock captured once in the browser. The server snapshot stays empty so hydration matches. */
function useSyncNow(): Date | null {
  return useSyncExternalStore(subscribeNothing, readClientNow, readServerNow);
}

interface DesktopClient {
  os: DesktopOs;
  phone: boolean;
}

const desktopClients = new Map<string, DesktopClient>();

function readDesktopClient(query: string): DesktopClient {
  const phone = window.matchMedia(query).matches;
  const os = detectDesktopOs(navigator.userAgent);
  const cached = desktopClients.get(query);
  if (cached && cached.os === os && cached.phone === phone) {
    return cached;
  }
  const next = { os, phone };
  desktopClients.set(query, next);
  return next;
}

function readServerDesktopClient() {
  return null;
}

/** Mac, Windows, or a narrow viewport. Null until the browser snapshot runs. */
function useSyncDesktopClient(breakpoint: string) {
  const query = `(max-width: calc(${breakpoint} - 0.1px))`;
  const subscribe = useCallback(
    (onChange: () => void) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
    [query],
  );
  const readClient = useCallback(() => readDesktopClient(query), [query]);
  return useSyncExternalStore(subscribe, readClient, readServerDesktopClient);
}

export { useSyncDesktopClient, useSyncNow };
