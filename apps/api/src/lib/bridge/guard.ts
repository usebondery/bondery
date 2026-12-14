/**
 * Bridge area guard: OAuth JWT, Bridge client id, version floor, device binding.
 */

import { API_ROUTES } from "@bondery/helpers";
import { BRIDGE_OAUTH_CLIENT_ID } from "@bondery/helpers/env/oauth-client-ids";
import type { FastifyReply, FastifyRequest } from "fastify";
import { BEARER_PREFIX, isJwtShapedToken } from "../auth/bearer-token-format.js";
import type { ResolvedAuthUser } from "../platform/auth/resolve-request-auth.js";
import { resolveOAuthBearerUser } from "../platform/auth/resolve-request-auth.js";
import { forbidden, unauthorized } from "../platform/errors/http-errors.js";
import { bindBridgeDevice } from "./device-header.js";
import { rejectOutdatedBridge } from "./version-check.js";

const DEVICE_REGISTRATION_PATH = `${API_ROUTES.BRIDGE}/devices`;

function extractBearerToken(request: FastifyRequest): string | undefined {
  const authHeader = request.headers.authorization;
  if (typeof authHeader !== "string" || !authHeader.startsWith(BEARER_PREFIX)) {
    return undefined;
  }
  return authHeader.slice(BEARER_PREFIX.length).trim() || undefined;
}

function requestPath(request: FastifyRequest): string {
  const path = request.url.split("?")[0] ?? request.url;
  return path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;
}

/** Registration creates the computer, so it is the one Bridge route with no device yet. */
function isBridgeDeviceRegistration(request: FastifyRequest): boolean {
  return request.method === "POST" && requestPath(request) === DEVICE_REGISTRATION_PATH;
}

async function applyBridgeAuth(
  request: FastifyRequest,
  reply: FastifyReply,
  user: ResolvedAuthUser,
): Promise<FastifyReply | undefined> {
  if (user.clientId !== BRIDGE_OAUTH_CLIENT_ID) {
    throw forbidden("This route accepts only the Bondery Bridge client", "bridge_client_forbidden");
  }

  request.authUser = user;
  request.authApiKey = null;

  const rejected = rejectOutdatedBridge(request, reply);
  if (rejected) {
    return rejected;
  }

  if (!isBridgeDeviceRegistration(request)) {
    await bindBridgeDevice(request);
  }
  return undefined;
}

/**
 * Rejects the request when it is not a Bridge access token at an accepted version.
 * Except on `POST /bridge/devices`, the device header must name this user's active computer.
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
