/**
 * Better Auth session and OAuth JWT resolution for Fastify request auth.
 */

import { prisma } from "@bondery/db";
import type { FastifyRequest } from "fastify";
import type { JWTPayload } from "jose";
import { BEARER_PREFIX, isJwtShapedToken } from "../../auth/bearer-token-format.js";
import {
  auth,
  resolveApiResourceAudience,
  resolveTrustedOAuthClientIds,
} from "../../auth/index.js";
import { toFetchHeaders } from "../../auth/request-headers.js";
import { verifyBonderyAccessJwt } from "../../auth/verify-access-jwt.js";
import { accountDeleted, unauthorized } from "../errors/http-errors.js";

type ResolvedAuthUser = {
  email: string;
  id: string;
};

/**
 * `account_deleted` needs proof: an access token that this server signed, and that is still valid,
 * names a user who no longer exists. No other credential outlives its user, because sessions and
 * API keys are rows that the deletion removes. So nobody can use this answer to look for accounts.
 */
type RequestAuthResult =
  | { status: "account_deleted" }
  | { status: "authenticated"; user: ResolvedAuthUser }
  | { status: "unauthenticated" };

const UNAUTHENTICATED: RequestAuthResult = { status: "unauthenticated" };

function extractBearerToken(request: FastifyRequest): string | undefined {
  const authHeader = request.headers.authorization;
  if (typeof authHeader !== "string" || !authHeader.startsWith(BEARER_PREFIX)) {
    return undefined;
  }

  return authHeader.slice(BEARER_PREFIX.length).trim() || undefined;
}

function isTrustedOAuthClient(payload: JWTPayload): boolean {
  const trustedClientIds = resolveTrustedOAuthClientIds();
  if (!trustedClientIds) {
    return true;
  }

  const clientId =
    (typeof payload["client_id"] === "string" && payload["client_id"]) ||
    (typeof payload["azp"] === "string" && payload["azp"]) ||
    null;

  return Boolean(clientId && trustedClientIds.has(clientId));
}

/** Verifies a resource-bound OAuth access JWT issued by this API's AS. */
async function resolveOAuthBearer(token: string): Promise<RequestAuthResult> {
  let payload: JWTPayload;
  try {
    payload = await verifyBonderyAccessJwt(token, {
      audience: resolveApiResourceAudience(),
      requiredScopes: ["api:access"],
    });
  } catch {
    return UNAUTHENTICATED;
  }

  if (!(payload.sub && isTrustedOAuthClient(payload))) {
    return UNAUTHENTICATED;
  }

  const user = await prisma.user.findUnique({
    select: { email: true, id: true },
    where: { id: payload.sub },
  });
  return user ? { status: "authenticated", user } : { status: "account_deleted" };
}

/**
 * Resolves the caller from Better Auth cookies or an opaque bearer session token.
 */
async function resolveBetterAuthSession(request: FastifyRequest): Promise<RequestAuthResult> {
  const session = await auth.api.getSession({ headers: toFetchHeaders(request) });
  if (!session?.user?.id) {
    return UNAUTHENTICATED;
  }

  return {
    status: "authenticated",
    user: { email: session.user.email, id: session.user.id },
  };
}

/**
 * Resolves the caller, or throws the 401 that says why there is none.
 * JWT-shaped tokens never fall back to opaque session lookup.
 */
export async function requireRequestAuthUser(request: FastifyRequest): Promise<ResolvedAuthUser> {
  const bearerToken = extractBearerToken(request);
  const result =
    bearerToken && isJwtShapedToken(bearerToken)
      ? await resolveOAuthBearer(bearerToken)
      : await resolveBetterAuthSession(request);

  if (result.status === "account_deleted") {
    throw accountDeleted();
  }
  if (result.status === "unauthenticated") {
    throw unauthorized("Unauthorized - Please log in", "auth_required");
  }
  return result.user;
}
