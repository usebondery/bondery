"use client";

import { detachPromise } from "@bondery/helpers/async";
import { useEffect } from "react";
import { retryApiConnection } from "@/lib/api/availabilityStore";
import { refreshAppShell } from "@/lib/app/refreshAppShell";

const FIRST_RETRY_MS = 2000;
const MAX_RETRY_MS = 30_000;

/**
 * Reloads the shell identity (name, photo, theme) after the API was unreachable during the
 * server render. The layout renders this only while it has no shell session, so the refresh
 * that succeeds also removes it.
 */
export function ShellSessionRecovery() {
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;

    const schedule = (delay: number) => {
      timer = setTimeout(() => detachPromise(attempt(delay)), delay);
    };

    const attempt = async (delay: number) => {
      const result = await retryApiConnection();
      if (cancelled) {
        return;
      }
      if (result !== "unavailable") {
        refreshAppShell();
      }
      // Keep going after a refresh too: the API can fail again before the layout reads it.
      if (result === "ok" || result === "unavailable") {
        schedule(Math.min(delay * 2, MAX_RETRY_MS));
      }
    };

    schedule(FIRST_RETRY_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  return null;
}
