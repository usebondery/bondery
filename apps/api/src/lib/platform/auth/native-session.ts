/**
 * Cookie-only Better Auth session that must be fresh.
 * JWT/opaque bearer without a BA cookie is rejected. Cookie wins if both exist.
 */

import type { FastifyReply, FastifyRequest } from "fastify";
import { auth } from "../../auth/index.js";
import { toFetchHeaders } from "../../auth/request-headers.js";
import { isSessionCreatedAtFresh } from "../../auth/session-freshness.js";
import { forbidden, unauthorized } from "../errors/http-errors.js";
import type { AppFastifyInstance } from "../fastify-types.js";

/** The session cookie name this deployment sets: secure prefix and cookie prefix included. */
async function sessionCookieName(): Promise<string> {
  const context = await auth.$context;
  return context.authCookies.sessionToken.name;
}

async function hasBetterAuthSessionCookie(request: FastifyRequest): Promise<boolean> {
  const raw = request.headers.cookie;
  if (typeof raw !== "string") {
    return false;
  }
  const prefix = `${await sessionCookieName()}=`;
  return raw.split(";").some((pair) => pair.trim().startsWith(prefix));
}

function cookieOnlyHeaders(request: FastifyRequest): Headers {
  const headers = toFetchHeaders(request);
  headers.delete("authorization");
  return headers;
}

type NativeAuthSession = Awaited<ReturnType<typeof auth.api.getSession>>;

function applyVerifiedNativeSession(request: FastifyRequest, session: NativeAuthSession): void {
  const user = session?.user;
  if (!session?.session || !user?.id || !user.email) {
    throw unauthorized("Unauthorized - Please log in", "auth_required");
  }

  if (!isSessionCreatedAtFresh(session.session.createdAt)) {
    throw forbidden("This action needs a recent confirmation", "session_not_fresh");
  }

  request.authUser = { clientId: null, email: user.email, id: user.id };
  request.authApiKey = null;
}

async function verifyNativeFreshSession(
  request: FastifyRequest,
  _reply: FastifyReply,
): Promise<void> {
  if (!(await hasBetterAuthSessionCookie(request))) {
    throw unauthorized("Unauthorized - Please log in", "auth_required");
  }

  const session = await auth.api.getSession({ headers: cookieOnlyHeaders(request) });
  applyVerifiedNativeSession(request, session);
}

/** Register cookie-fresh Better Auth session auth on a route module. */
export function registerNativeSessionAuthHooks(fastify: AppFastifyInstance): void {
  fastify.addHook("onRequest", verifyNativeFreshSession);
}
