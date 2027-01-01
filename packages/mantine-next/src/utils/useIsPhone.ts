"use client";

import { useSyncExternalStore } from "react";
import { PHONE_MEDIA_QUERY } from "#utils/phoneMediaQuery.js";

function subscribe(onChange: () => void): () => void {
  const media = window.matchMedia(PHONE_MEDIA_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

const readIsPhone = () => window.matchMedia(PHONE_MEDIA_QUERY).matches;
const readUnknown = () => null;

/**
 * Whether the phone layout applies. Null in the server HTML and while React hydrates it: render both
 * layouts then, and let CSS show the right one. Mantine `useMediaQuery` answers false in that state,
 * which would leave a phone without content until JavaScript has run.
 */
export function useIsPhone(): boolean | null {
  return useSyncExternalStore<boolean | null>(subscribe, readIsPhone, readUnknown);
}
