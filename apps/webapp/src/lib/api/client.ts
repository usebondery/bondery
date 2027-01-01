import { detachPromise } from "@bondery/helpers/async";
import { requestSource } from "@bondery/helpers/boundary";
import { IDEMPOTENCY_KEY_HEADER, toBffApiPath } from "@bondery/helpers/globals/paths";
import {
  fetchWithDeadline,
  isRequestTimeoutError,
} from "@bondery/helpers/http/fetch-with-deadline";
import { generateId } from "@bondery/helpers/ids/generate-id";
import type { z } from "zod";
import { applyTransportErrorPolicy } from "@/lib/api/applyTransportErrorPolicy";
import { CLIENT_TIMEOUT_MS } from "@/lib/api/requestTimeouts";
import { handleUnauthorizedSession } from "@/lib/auth/handleUnauthorizedSession";
import { isSessionExpiredResponse } from "@/lib/auth/unauthorized";
import {
  canReplayRequestBody,
  IDEMPOTENCY_ATTEMPT_LIMIT,
  idempotencyWaitSeconds,
  isRetryableIdempotencyStatus,
  methodSendsIdempotencyKey,
  readIdempotencyErrorCode,
} from "./idempotencyAttempt";
import {
  assertApiResponseOk,
  parseApiJsonResponse,
  parseApiJsonResponseOrNull,
} from "./parseResponse";

interface ClientApiOptions {
  /** Default true. False sends no `Idempotency-Key` and disables automatic retries. */
  idempotency?: boolean;
  /** How long one attempt may take, with its body. Default `CLIENT_TIMEOUT_MS`. */
  timeoutMs?: number;
}

/**
 * One `clientApiJson`, `clientApiSend` or `clientApiFetch` call is one attempt.
 * Retries inside that call reuse the same `Idempotency-Key` and the same body.
 * A later call mints a new key.
 *
 * A timeout is not retried: the user has waited the full time already, and the API may still be
 * working on the first attempt.
 *
 * With `idempotency: false` the call sends no key and never retries. Use it only for a route
 * that refuses a key because its response holds a secret, such as a new device password: the
 * API would keep that response for replay, and a blind retry could mint a second secret.
 */
async function attemptClientApi(
  path: string,
  init?: RequestInit,
  options?: ClientApiOptions,
): Promise<Response> {
  const sendsKey = options?.idempotency !== false;
  const requestInit = requestInitForAttempt(init, sendsKey);
  const replayable = sendsKey && canReplayRequestBody(requestInit.body);
  const url = toBffApiPath(path);
  const timeoutMs = options?.timeoutMs ?? CLIENT_TIMEOUT_MS;

  for (let attempt = 0; attempt < IDEMPOTENCY_ATTEMPT_LIMIT; attempt += 1) {
    let response: Response;
    try {
      response = await fetchWithDeadline(url, requestInit, { timeoutMs });
    } catch (error) {
      if (
        isAbortError(error) ||
        isRequestTimeoutError(error) ||
        !replayable ||
        attempt >= IDEMPOTENCY_ATTEMPT_LIMIT - 1
      ) {
        throw error;
      }
      await waitSeconds(idempotencyWaitSeconds(null, attempt), requestInit.signal);
      continue;
    }

    const decision = await classifyResponse(response);
    const retry = decision.retry && replayable && attempt < IDEMPOTENCY_ATTEMPT_LIMIT - 1;
    if (!retry) {
      return decision.response;
    }
    await cancelResponseBody(decision.response);
    await waitSeconds(idempotencyWaitSeconds(decision.retryAfter, attempt), requestInit.signal);
  }

  throw new Error("Idempotency attempt ended without a response.");
}

function requestInitForAttempt(init: RequestInit | undefined, sendsKey: boolean): RequestInit {
  const headers = new Headers(init?.headers);
  if (sendsKey && methodSendsIdempotencyKey(init?.method) && !headers.has(IDEMPOTENCY_KEY_HEADER)) {
    headers.set(IDEMPOTENCY_KEY_HEADER, generateId());
  }
  return {
    ...init,
    credentials: init?.credentials ?? "include",
    headers,
  };
}

/**
 * Read `Retry-After` before `response.text()`.
 * A `409` body is read once, then returned on a new `Response` so the caller can read it.
 */
async function classifyResponse(response: Response): Promise<{
  response: Response;
  retry: boolean;
  retryAfter: string | null;
}> {
  const retryAfter = response.headers.get("Retry-After");
  if (response.status !== 409) {
    return {
      response,
      retry: isRetryableIdempotencyStatus(response.status, null),
      retryAfter,
    };
  }

  const bodyText = await response.text();
  return {
    response: new Response(bodyText, {
      headers: new Headers(response.headers),
      status: response.status,
      statusText: response.statusText,
    }),
    retry: isRetryableIdempotencyStatus(response.status, readIdempotencyErrorCode(bodyText)),
    retryAfter,
  };
}

/** A consumed `409` body can reject `cancel`. That rejection does not stop the retry. */
async function cancelResponseBody(response: Response): Promise<void> {
  if (!response.body) {
    return;
  }
  try {
    await response.body.cancel();
  } catch {
    // The stream is already finished.
  }
}

function waitSeconds(seconds: number, signal?: AbortSignal | null): Promise<void> {
  if (signal?.aborted) {
    throw abortError(signal);
  }
  const ms = seconds * 1000;
  if (ms <= 0) {
    return Promise.resolve();
  }
  if (!signal) {
    return new Promise((resolve) => {
      setTimeout(resolve, ms);
    });
  }
  const activeSignal = signal;
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError(activeSignal));
    };
    const timer = setTimeout(() => {
      activeSignal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    activeSignal.addEventListener("abort", onAbort, { once: true });
  });
}

function abortError(signal: AbortSignal): Error {
  if (signal.reason instanceof Error) {
    const { reason } = signal;
    if (reason.name === "AbortError") {
      return reason;
    }
  }
  return new DOMException("The operation was aborted.", "AbortError");
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

export { ApiError } from "@bondery/helpers/api";
export {
  applyTransportErrorPolicy,
  applyTransportResponsePolicy,
} from "./applyTransportErrorPolicy";

export async function clientApiFetch(
  path: string,
  init?: RequestInit,
  options?: ClientApiOptions,
): Promise<Response> {
  return attemptClientApi(path, init, options);
}

/** Reads the response against `schema`. Use `clientApiSend` when the caller ignores the body. */
export async function clientApiJson<S extends z.ZodType>(
  path: string,
  schema: S,
  init?: RequestInit,
  options?: ClientApiOptions,
): Promise<z.output<S>> {
  try {
    const response = await attemptClientApi(path, init, options);
    return await parseApiJsonResponse(response, schema, requestSource(path, init?.method));
  } catch (error) {
    if (!isAbortError(error)) {
      applyTransportErrorPolicy(error);
    }
    throw error;
  }
}

/** Sends a request whose response body nobody reads. Throws `ApiError` for a non-2xx response. */
export async function clientApiSend(
  path: string,
  init?: RequestInit,
  options?: ClientApiOptions,
): Promise<void> {
  try {
    await assertApiResponseOk(await attemptClientApi(path, init, options));
  } catch (error) {
    if (!isAbortError(error)) {
      applyTransportErrorPolicy(error);
    }
    throw error;
  }
}

/** Returns null on network failure, non-2xx, or a body of another shape — for prefetch / graceful degradation. */
export async function clientApiJsonOrNull<S extends z.ZodType>(
  path: string,
  schema: S,
  init?: RequestInit,
  options?: ClientApiOptions,
): Promise<z.output<S> | null> {
  try {
    const response = await attemptClientApi(path, init, options);
    if (await isSessionExpiredResponse(response)) {
      detachPromise(handleUnauthorizedSession());
      return null;
    }
    return await parseApiJsonResponseOrNull(response, schema, requestSource(path, init?.method));
  } catch (error) {
    if (isAbortError(error)) {
      throw error;
    }
    return null;
  }
}
