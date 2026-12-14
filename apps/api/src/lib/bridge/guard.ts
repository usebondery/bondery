/**
 * Bridge area guard: OAuth JWT, Bridge client id, version floor, device header.
 */

import { BRIDGE_OAUTH_CLIENT_ID } from "@bondery/helpers/env/oauth-client-ids";
import type { FastifyReply, FastifyRequest } from "fastify";
import { BEARER_PREFIX, isJwtShapedToken } from "../auth/bearer-token-format.js";
import { resolveOAuthBearerUser } from "../platform/auth/resolve-request-auth.js";
import { forbidden, unauthorized } from "../platform/errors/http-errors.js";
import { rememberBridgeDeviceHeader } from "./device-header.js";
import { rejectOutdatedBridge } from "./version-check.js";

function extractBearerToken(request: FastifyRequest): string | undefined {
  const authHeader = request.headers.authorization;
  if (typeof authHeader !== "string" || !authHeader.startsWith(BEARER_PREFIX)) {
    return undefined;
  }
  return authHeader.slice(BEARER_PREFIX.length).trim() || undefined;
}

function applyBridgeAuth(
  request: FastifyRequest,
  reply: FastifyReply,
  user: NonNullable<FastifyRequest["authUser"]>,
): FastifyReply | undefined {
  if (user.clientId !== BRIDGE_OAUTH_CLIENT_ID) {
    throw forbidden("This route accepts only the Bondery Bridge client", "bridge_client_forbidden");
  }

  request.authUser = user;
  request.authApiKey = null;

  const rejected = rejectOutdatedBridge(request, reply);
  if (rejected) {
    return rejected;
  }

  rememberBridgeDeviceHeader(request);
  return undefined;
}

/**
 * Rejects the request when it is not a Bridge access token at an accepted version.
 * Stores `X-Bondery-Bridge-Device` when that header is present.
 */
export async function enforceBridgeRequest(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply | undefined> {
  const bearerToken = extractBearerToken(request);
  if (!bearerToken || !isJwtShapedToken(bearerToken)) {
    throw unauthorized("Unauthorized - Please log in", "auth_required");
  }

  const user = await resolveOAuthBearerUser(bearerToken);
  if (!user) {
    throw unauthorized("Unauthorized - Please log in", "auth_required");
  }

  return applyBridgeAuth(request, reply, user);
}
