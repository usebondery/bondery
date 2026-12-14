/**
 * One Voyager GET, classified the way every LinkedIn op stops.
 * 429 and 999 are throttled. A login-wall redirect is `auth_required`.
 */

import type { LinkedInHost } from "#linkedin/scrape/transport/types.js";

const THROTTLE_STATUSES: ReadonlySet<number> = new Set([429, 999]);

type VoyagerCallResult =
  | { body: unknown; kind: "ok" }
  | { kind: "auth_required" }
  | { kind: "network"; message: string }
  | { kind: "throttled"; status: number }
  | { kind: "timeout"; message: string }
  | { kind: "unknown"; message: string };

function messageOf(error: unknown): string {
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  return "The Voyager request failed.";
}

/** GETs `path`. Resolves for every HTTP outcome. Does not throw. */
async function callVoyager(host: LinkedInHost, path: string): Promise<VoyagerCallResult> {
  if (host.voyager.getCsrfToken() === null) {
    return { kind: "auth_required" };
  }
  try {
    const response = await host.voyager.getJson(path);
    if (THROTTLE_STATUSES.has(response.status)) {
      return { kind: "throttled", status: response.status };
    }
    if (response.authRedirect) {
      return { kind: "auth_required" };
    }
    if (response.status < 200 || response.status >= 300) {
      return { kind: "unknown", message: `LinkedIn answered ${response.status}.` };
    }
    return { body: response.body, kind: "ok" };
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      return { kind: "timeout", message: "The Voyager request timed out." };
    }
    if (error instanceof TypeError) {
      return { kind: "network", message: messageOf(error) };
    }
    const message = messageOf(error);
    if (message.includes("JSESSIONID")) {
      return { kind: "auth_required" };
    }
    return { kind: "unknown", message };
  }
}

export type { VoyagerCallResult };
export { callVoyager };
