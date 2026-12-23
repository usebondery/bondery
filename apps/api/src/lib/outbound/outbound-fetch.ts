/**
 * The one door for a URL that a caller, a file or a provider supplied.
 *
 * Rules: `http` and `https` only, public addresses only (checked on the socket), each redirect
 * checked again, one deadline for all hops and the body, and a byte cap on the stream.
 */
import { get as httpGet, type IncomingMessage } from "node:http";
import { get as httpsGet } from "node:https";
import { createGuardedAgents, type GuardedTransport } from "./guarded-agents.js";
import { createNonPublicBlockList } from "./public-addresses.js";

const MAX_REDIRECTS = 3;
const DEFAULT_TIMEOUT_MS = 8000;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const HTTP_OK = 200;

type OutboundRefusal =
  | "bad_status"
  | "blocked_address"
  | "insecure_redirect"
  | "invalid_url"
  | "network_error"
  | "timeout"
  | "too_large"
  | "too_many_redirects";

/** Why an outbound request gave no result. For logs only: never send `reason` to a client. */
class OutboundRequestError extends Error {
  readonly reason: OutboundRefusal;

  constructor(reason: OutboundRefusal, options?: ErrorOptions) {
    super(`Outbound request refused: ${reason}`, options);
    this.name = "OutboundRequestError";
    this.reason = reason;
  }
}

interface OutboundRequestOptions {
  accept: string;
  maxBytes: number;
  timeoutMs?: number;
}

interface OutboundResponse {
  bytes: Buffer;
  /** Media type in lower case with no parameters. Empty when the server sent none. */
  contentType: string;
}

let agents = createGuardedAgents({ blockList: createNonPublicBlockList() });

function parseOutboundUrl(value: string, base?: URL): URL {
  const url = URL.parse(value, base);
  if (!url || (url.protocol !== "http:" && url.protocol !== "https:")) {
    throw new OutboundRequestError("invalid_url");
  }
  if (url.username || url.password) {
    throw new OutboundRequestError("invalid_url");
  }
  return url;
}

function errorCode(error: unknown): string | undefined {
  return error instanceof Error && "code" in error ? String(error.code) : undefined;
}

function toOutboundError(error: unknown, signal: AbortSignal): OutboundRequestError {
  if (error instanceof OutboundRequestError) {
    return error;
  }
  if (signal.aborted) {
    return new OutboundRequestError("timeout", { cause: error });
  }
  const isBlocked = errorCode(error) === "ERR_IP_BLOCKED";
  return new OutboundRequestError(isBlocked ? "blocked_address" : "network_error", {
    cause: error,
  });
}

function openRequest(url: URL, accept: string, signal: AbortSignal): Promise<IncomingMessage> {
  const isHttps = url.protocol === "https:";
  const headers = {
    accept,
    "accept-encoding": "identity",
    "user-agent": "Mozilla/5.0 (compatible; Bondery; +https://usebondery.com)",
  };
  return new Promise((resolve, reject) => {
    const request = isHttps
      ? httpsGet(url, { agent: agents.https, headers, signal }, resolve)
      : httpGet(url, { agent: agents.http, headers, signal }, resolve);
    request.on("error", reject);
  });
}

async function readCapped(response: IncomingMessage, maxBytes: number): Promise<Buffer> {
  // A declared length can only refuse early. The count below is the limit.
  if (Number(response.headers["content-length"]) > maxBytes) {
    throw new OutboundRequestError("too_large");
  }
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of response as AsyncIterable<Buffer>) {
    total += chunk.length;
    if (total > maxBytes) {
      throw new OutboundRequestError("too_large");
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, total);
}

function mediaType(response: IncomingMessage): string {
  return response.headers["content-type"]?.split(";")[0]?.trim().toLowerCase() ?? "";
}

function redirectTarget(response: IncomingMessage, from: URL): URL | null {
  const { location } = response.headers;
  if (!REDIRECT_STATUSES.has(response.statusCode ?? 0) || !location) {
    return null;
  }
  const target = parseOutboundUrl(location, from);
  if (from.protocol === "https:" && target.protocol === "http:") {
    throw new OutboundRequestError("insecure_redirect");
  }
  return target;
}

/** One request. Returns the body, or the next URL when the server redirects. */
async function requestHop(
  url: URL,
  options: OutboundRequestOptions,
  signal: AbortSignal,
): Promise<OutboundResponse | URL> {
  const response = await openRequest(url, options.accept, signal);
  try {
    const target = redirectTarget(response, url);
    if (target) {
      return target;
    }
    if (response.statusCode !== HTTP_OK) {
      throw new OutboundRequestError("bad_status");
    }
    return {
      bytes: await readCapped(response, options.maxBytes),
      contentType: mediaType(response),
    };
  } finally {
    response.destroy();
  }
}

/** Test hook: reach a local server, answer DNS, or trust a test certificate. `null` resets it. */
export function setOutboundTransportForTests(transport: Partial<GuardedTransport> | null): void {
  agents = createGuardedAgents({ blockList: createNonPublicBlockList(), ...transport });
}

/**
 * GET an untrusted URL and return its body.
 *
 * @throws OutboundRequestError for every refused or failed request.
 */
export async function fetchUntrustedUrl(
  value: string,
  options: OutboundRequestOptions,
): Promise<OutboundResponse> {
  const signal = AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  try {
    let url = parseOutboundUrl(value);
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      // Each hop depends on the redirect of the one before it.
      const result = await requestHop(url, options, signal);
      if (!(result instanceof URL)) {
        return result;
      }
      url = result;
    }
    throw new OutboundRequestError("too_many_redirects");
  } catch (error) {
    throw toOutboundError(error, signal);
  }
}

export { OutboundRequestError };
