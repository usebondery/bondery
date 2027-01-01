import { requestSource } from "@bondery/helpers/boundary";
import { withResponseDeadline } from "@bondery/helpers/http/fetch-with-deadline";
import type { z } from "zod";
import {
  applyServerTransportErrorPolicy,
  applyServerTransportResponsePolicy,
} from "@/lib/api/applyServerTransportPolicy";
import { SERVER_TIMEOUT_MS } from "@/lib/api/requestTimeouts";
import { joinApiUrl, resolveServerApiBaseUrl } from "@/lib/api/resolveServerApiUrl";
import { handleServerUnauthorizedSession } from "@/lib/auth/handleServerUnauthorizedSession";
import { resolveServerSession } from "@/lib/auth/resolveServerSession";
import { isSessionExpiredResponse } from "@/lib/auth/unauthorized";
import { parseApiJsonResponse, parseApiJsonResponseOrNull } from "./parseResponse";

function resolveServerUrl(path: string): string {
  return joinApiUrl(resolveServerApiBaseUrl(), path);
}

async function buildServerHeaders(init: RequestInit | undefined): Promise<Headers> {
  const headers = new Headers(init?.headers);
  const session = await resolveServerSession();

  if (session.status === "ok") {
    headers.set("Authorization", `Bearer ${session.accessToken}`);
  }

  return headers;
}

export { ApiError } from "@bondery/helpers/api";
export {
  applyServerTransportErrorPolicy,
  applyServerTransportResponsePolicy,
} from "@/lib/api/applyServerTransportPolicy";

export type ServerApiFetchOptions = {
  /** Next.js fetch cache options passed through to fetch(). */
  next?: { tags?: string[]; revalidate?: number | false };
  cache?: RequestCache;
  /**
   * Default true for RSC. When true, 401/outage signals redirect via transport policy.
   * Set false for BFF routes and routing probes (getAppSession).
   */
  transportPolicy?: boolean;
  /** How long the call may take. Default `SERVER_TIMEOUT_MS`. */
  timeoutMs?: number;
  /** `"headers"` for a response that is streamed on to the browser. Default `"body"`. */
  deadlineCovers?: "body" | "headers";
};

export async function serverApiFetch(
  path: string,
  init?: RequestInit,
  options: ServerApiFetchOptions = {},
): Promise<Response> {
  const {
    cache,
    deadlineCovers,
    next,
    timeoutMs = SERVER_TIMEOUT_MS,
    transportPolicy = true,
  } = options;
  const url = resolveServerUrl(path);
  const headers = await buildServerHeaders(init);

  try {
    const response = await withResponseDeadline(
      (signal) =>
        // The signal goes inside the Request. Next.js shares one response between equal GETs in
        // a render, and a `signal` in the options of fetch() turns that off.
        fetch(
          new Request(url, {
            ...init,
            headers,
            signal,
            ...(cache !== undefined ? { cache } : {}),
          }),
          next !== undefined ? { next } : undefined,
        ),
      { covers: deadlineCovers, signal: init?.signal, timeoutMs },
    );

    if (transportPolicy) {
      await applyServerTransportResponsePolicy(response);
    }

    return response;
  } catch (error) {
    if (transportPolicy) {
      await applyServerTransportErrorPolicy(error);
    }
    throw error;
  }
}

export async function serverApiJson<S extends z.ZodType>(
  path: string,
  schema: S,
  init?: RequestInit,
  options: ServerApiFetchOptions = {},
): Promise<z.output<S>> {
  try {
    const response = await serverApiFetch(path, init, options);
    return await parseApiJsonResponse(response, schema, requestSource(path, init?.method));
  } catch (error) {
    if (options.transportPolicy !== false) {
      await applyServerTransportErrorPolicy(error);
    }
    throw error;
  }
}

/** Returns null on network failure, non-2xx, or a body of another shape — for prefetch / graceful degradation. */
export async function serverApiJsonOrNull<S extends z.ZodType>(
  path: string,
  schema: S,
  init?: RequestInit,
  options: ServerApiFetchOptions = {},
): Promise<z.output<S> | null> {
  try {
    const response = await serverApiFetch(path, init, {
      ...options,
      transportPolicy: false,
    });

    if (await isSessionExpiredResponse(response)) {
      await handleServerUnauthorizedSession();
    }

    return await parseApiJsonResponseOrNull(response, schema, requestSource(path, init?.method));
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw error;
    }
    return null;
  }
}
