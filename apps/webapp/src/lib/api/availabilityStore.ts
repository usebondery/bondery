"use client";

import type { SessionEndReason } from "@bondery/helpers/api";
import { API_ROUTES, toBffApiPath } from "@bondery/helpers/globals/paths";
import { isApiUnavailableResponseStatus } from "@/lib/api/availability";
import { sessionEndReasonFromResponse } from "@/lib/auth/unauthorized";

export type ApiConnectionRetryResult = SessionEndReason | "ok" | "unavailable";

/**
 * Session probe for stale `/app/unavailable` bookmarks.
 * Hop-down in the product shell is silent — this does not drive global chrome.
 */
export async function retryApiConnection(): Promise<ApiConnectionRetryResult> {
  try {
    const response = await fetch(toBffApiPath(API_ROUTES.ME_SESSION), {
      credentials: "include",
    });

    if (response.ok) {
      return "ok";
    }

    if (response.status === 401) {
      return (await sessionEndReasonFromResponse(response)) ?? "session_expired";
    }

    if (isApiUnavailableResponseStatus(response.status)) {
      return "unavailable";
    }

    return "ok";
  } catch {
    return "unavailable";
  }
}
