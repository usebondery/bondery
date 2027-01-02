"use client";

import { sessionEndReasonFromError } from "@bondery/helpers/api";
import { detachPromise } from "@bondery/helpers/async";
import { endSession } from "@/lib/auth/endSession";
import { sessionEndReasonFromResponse } from "@/lib/auth/unauthorized";

/**
 * Apply global session policy for thrown transport errors.
 * Hop-down (502/503/504 / network) stays silent here — product queries own skeleton/error UI.
 */
export function applyTransportErrorPolicy(error: unknown): void {
  const reason = sessionEndReasonFromError(error);
  if (reason) {
    detachPromise(endSession({ reason }));
  }
}

/**
 * Apply global session policy for raw fetch Response objects.
 * Hop-down statuses do not change the URL or show app-wide chrome.
 */
export async function applyTransportResponsePolicy(response: Response): Promise<void> {
  const reason = await sessionEndReasonFromResponse(response);
  if (reason) {
    detachPromise(endSession({ reason }));
  }
}
