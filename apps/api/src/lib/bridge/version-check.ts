/**
 * Bridge protocol floor for routes in the `bridge` area.
 * A missing or older `X-Bondery-Bridge-Version` receives HTTP 426.
 */

import { isVersionBelow, MIN_BRIDGE_VERSION } from "@bondery/helpers";
import { buildAgentMessage, getErrorDocUrl } from "@bondery/schemas/errors";
import type { FastifyReply, FastifyRequest } from "fastify";
import { URLS } from "../platform/config.js";

const TRAILING_SLASH_PATTERN = /\/$/u;
const BRIDGE_VERSION_HEADER = "x-bondery-bridge-version";

function websiteBaseUrl(): string {
  return (URLS.website ?? "https://usebondery.com").replace(TRAILING_SLASH_PATTERN, "");
}

function bridgeVersionHeader(request: FastifyRequest): string | undefined {
  const raw = request.headers[BRIDGE_VERSION_HEADER];
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Sends 426 when the Bridge version is missing or below {@link MIN_BRIDGE_VERSION}.
 * Returns the reply when the response was sent, otherwise null.
 */
export function rejectOutdatedBridge(
  request: FastifyRequest,
  reply: FastifyReply,
): FastifyReply | null {
  const version = bridgeVersionHeader(request);
  if (version && !isVersionBelow(version, MIN_BRIDGE_VERSION)) {
    return null;
  }

  const message = "Bridge update required";
  return reply
    .code(426)
    .header("Upgrade", "X-Bondery-Bridge-Version")
    .send({
      error: {
        agent_message: buildAgentMessage("bridge_outdated", message),
        code: "bridge_outdated",
        details: { minVersion: MIN_BRIDGE_VERSION },
        doc_url: getErrorDocUrl("bridge_outdated", websiteBaseUrl()),
        message,
        request_id: request.id,
        type: "invalid_request_error",
      },
    });
}
