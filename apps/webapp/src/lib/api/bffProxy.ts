import { buildNestedErrorResponse } from "@/lib/api/buildNestedErrorResponse";
import { PROXY_TIMEOUT_MS } from "@/lib/api/requestTimeouts";
import { type ServerApiFetchOptions, serverApiFetch } from "@/lib/api/server";

/**
 * BFF-safe upstream fetch: never applies RSC transport redirects.
 * Returns synthetic 503 JSON when the upstream API is unreachable or never answers.
 *
 * The body is streamed on, so the deadline covers the headers only. The browser sets the limit
 * for the whole call.
 */
export async function bffProxyFetch(
  path: string,
  init?: RequestInit,
  options: Omit<ServerApiFetchOptions, "transportPolicy"> = {},
): Promise<Response> {
  try {
    return await serverApiFetch(path, init, {
      deadlineCovers: "headers",
      timeoutMs: PROXY_TIMEOUT_MS,
      ...options,
      transportPolicy: false,
    });
  } catch {
    return buildNestedErrorResponse({
      code: "service_unavailable",
      message: "Service unavailable",
      status: 503,
    });
  }
}
