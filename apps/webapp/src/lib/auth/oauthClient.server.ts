import { fetchWithDeadline } from "@bondery/helpers/http/fetch-with-deadline";
import { SMALL_REQUEST_TIMEOUT_MS, TOKEN_TIMEOUT_MS } from "@/lib/api/requestTimeouts";
import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { parseBoundary, readJson } from "@bondery/helpers/boundary";
import { BETTER_AUTH_BASE_PATH, betterAuthPath } from "@bondery/helpers/globals/paths";
import { createRemoteJWKSet, EncryptJWT, jwtDecrypt, jwtVerify } from "jose";
import { z } from "zod";
import {
  joinApiUrl,
  resolvePublicApiBaseUrl,
  resolveServerApiBaseUrl,
} from "@/lib/api/resolveServerApiUrl";

const TRAILING_SLASHES = /\/+$/u;

// `api:access` is the scope tied to the API's single canonical protected
// resource (see apps/api/src/lib/auth/index.ts) — omitting it, or omitting
// the `resource` parameter below, makes the AS issue a token this resource
// server will reject (enforcePerClientResources + audience check both fail
// closed on an unscoped/unresourced token).
const OAUTH_SCOPE = "openid profile email offline_access api:access";

function apiResourceIdentifier(): string {
  return resolvePublicApiBaseUrl().replace(TRAILING_SLASHES, "");
}

function oauthIssuerIdentifier(): string {
  return `${apiResourceIdentifier()}${BETTER_AUTH_BASE_PATH}`;
}
const OAUTH_FLOW_TTL_SECONDS = 10 * 60;

// 10 minutes — just long enough for the AS round-trip
const SESSION_COOKIE_TTL_SECONDS = 60 * 60 * 24 * 30;

// matches refreshTokenExpiresIn default (30 days)

/** An OAuth error can come back with status 200. Then there is no `access_token`, and no session. */
const tokenResponseSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().optional(),
  id_token: z.string().optional(),
  refresh_token: z.string().optional(),
});

type TokenResponse = z.output<typeof tokenResponseSchema>;

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function webappOAuthClientId(): string {
  return requireEnv("BONDERY_PUBLIC_WEBAPP_OAUTH_CLIENT_ID");
}

function webappOAuthClientSecret(): string {
  return requireEnv("BONDERY_PRIVATE_WEBAPP_OAUTH_CLIENT_SECRET");
}

function sessionEncryptionKey(): Uint8Array {
  return createHash("sha256").update(requireEnv("BONDERY_PRIVATE_WEBAPP_SESSION_SECRET")).digest();
}

async function requestToken(body: URLSearchParams): Promise<TokenResponse | null> {
  const payload = body.toString();
  try {
    const response = await fetchWithDeadline(
      joinApiUrl(resolveServerApiBaseUrl(), betterAuthPath("/oauth2/token")),
      {
        body: payload,
        cache: "no-store",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        method: "POST",
      },
      { timeoutMs: TOKEN_TIMEOUT_MS },
    );

    if (!response.ok) {
      return null;
    }

    return await readJson(response, tokenResponseSchema, "POST /oauth2/token");
  } catch {
    return null;
  }
}

async function requestRefreshedTokens(refreshToken: string): Promise<TokenResponse | null> {
  return requestToken(
    new URLSearchParams({
      client_id: webappOAuthClientId(),
      client_secret: webappOAuthClientSecret(),
      grant_type: "refresh_token",
      refresh_token: refreshToken,
      // Refresh requests must keep requesting the same resource explicitly —
      // omitting it must not silently widen/narrow the token's audience.
      resource: apiResourceIdentifier(),
    }),
  );
}

let jwks: ReturnType<typeof createRemoteJWKSet> | null = null;

function getJwks(): ReturnType<typeof createRemoteJWKSet> {
  jwks ??= createRemoteJWKSet(
    new URL(joinApiUrl(resolveServerApiBaseUrl(), betterAuthPath("/jwks"))),
  );
  return jwks;
}

/**
 * Verifies the id_token's signature/`iss`/`aud` and returns only its protocol
 * identity (`sub`) — Better Auth 1.7 stopped putting profile/email claims on
 * authorization-code ID tokens, so `sub` is all that's trustworthy here.
 * Profile fields must come from `/oauth2/userinfo` (see `fetchUserInfo`).
 */
async function verifyIdTokenSubject(idToken: string): Promise<string> {
  const { payload } = await jwtVerify(idToken, getJwks(), {
    audience: webappOAuthClientId(),
    issuer: oauthIssuerIdentifier(),
  });

  if (typeof payload.sub !== "string" || !payload.sub) {
    throw new Error("id_token missing sub claim");
  }
  return payload.sub;
}

const userInfoResponseSchema = z.object({
  email: z.string().nullish(),
  email_verified: z.boolean().nullish(),
  name: z.string().nullish(),
  picture: z.string().nullish(),
  sub: z.string().min(1),
});

type UserInfoResponse = z.output<typeof userInfoResponseSchema>;

/** Fetches profile claims from the AS's UserInfo endpoint using the access token. */
async function fetchUserInfo(accessToken: string): Promise<UserInfoResponse> {
  const response = await fetchWithDeadline(
    joinApiUrl(resolveServerApiBaseUrl(), betterAuthPath("/oauth2/userinfo")),
    {
      cache: "no-store",
      headers: { Authorization: `Bearer ${accessToken}` },
    },
    { timeoutMs: SMALL_REQUEST_TIMEOUT_MS },
  );
  if (!response.ok) {
    throw new Error(`userinfo request failed with status ${response.status}`);
  }
  return readJson(response, userInfoResponseSchema, "GET /oauth2/userinfo");
}

async function resolveSessionUserFromTokens(
  tokens: TokenResponse & { id_token: string },
): Promise<WebappSessionUser> {
  const idTokenSubject = await verifyIdTokenSubject(tokens.id_token);
  const userInfo = await fetchUserInfo(tokens.access_token);

  // The ID token's `sub` is the only protocol-verified identity; the
  // UserInfo response is fetched using the access token minted for the same
  // grant, but its `sub` must still match to rule out any mismatch.
  if (userInfo.sub !== idTokenSubject) {
    throw new Error("userinfo sub does not match id_token sub");
  }

  return {
    email: userInfo.email ?? "",
    emailVerified: userInfo.email_verified === true,
    id: idTokenSubject,
    image: userInfo.picture ?? null,
    name: userInfo.name ?? "",
  };
}

function buildSessionPayload(
  tokens: TokenResponse | null,
  user: WebappSessionUser,
  fallbackRefreshToken?: string,
): WebappSessionPayload | null {
  const refreshToken = tokens?.refresh_token ?? fallbackRefreshToken;
  if (!tokens?.access_token || !refreshToken) {
    return null;
  }

  return {
    accessToken: tokens.access_token,
    accessTokenExpiresAt: Math.floor(Date.now() / 1000) + (tokens.expires_in ?? 3600),
    refreshToken,
    user,
  };
}

async function encryptPayload(
  payload: Record<string, unknown>,
  ttlSeconds: number,
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return new EncryptJWT(payload)
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .setIssuedAt(now)
    .setExpirationTime(now + ttlSeconds)
    .encrypt(sessionEncryptionKey());
}

/** A cookie that an older release wrote in another shape gives `null`, as an expired one does. */
async function decryptPayload<S extends z.ZodType>(
  token: string,
  schema: S,
): Promise<z.output<S> | null> {
  try {
    const { payload } = await jwtDecrypt(token, sessionEncryptionKey());
    return parseBoundary(payload, schema, "encrypted cookie");
  } catch {
    return null;
  }
}

type CookieOptions = {
  httpOnly: true;
  maxAge: number;
  path: "/";
  sameSite: "lax";
  secure: boolean;
};

/**
 * The webapp's own OAuth-BFF client against the API's `oauth-provider` Authorization
 * Server. Independent of Better Auth's native browser session (see client.ts) — this
 * is the confidential-client credential the webapp server holds for its own RSC/BFF
 * data fetching, obtained via a real Authorization Code + PKCE exchange.
 */

const webappSessionUserSchema = z.object({
  email: z.string(),
  emailVerified: z.boolean(),
  id: z.string().min(1),
  image: z.string().nullish(),
  name: z.string(),
});

const webappSessionPayloadSchema = z.object({
  accessToken: z.string().min(1),
  accessTokenExpiresAt: z.number(), // unix seconds
  refreshToken: z.string().min(1),
  user: webappSessionUserSchema,
});

const oauthFlowPayloadSchema = z.object({
  codeVerifier: z.string().min(1),
  redirectTo: z.string().nullable(),
  state: z.string().min(1),
});

export type WebappSessionUser = z.output<typeof webappSessionUserSchema>;
export type WebappSessionPayload = z.output<typeof webappSessionPayloadSchema>;
export type OAuthFlowPayload = z.output<typeof oauthFlowPayloadSchema>;

export function generateCodeVerifier(): string {
  return randomBytes(32).toString("base64url");
}

export function generateCodeChallenge(codeVerifier: string): string {
  return createHash("sha256").update(codeVerifier).digest("base64url");
}

export function generateOAuthState(): string {
  return randomBytes(16).toString("hex");
}

/** Builds the API's own `/oauth2/authorize` URL for the webapp's confidential client. */
export function buildAuthorizeUrl(params: {
  codeChallenge: string;
  redirectUri: string;
  state: string;
}): string {
  const url = new URL(joinApiUrl(resolvePublicApiBaseUrl(), betterAuthPath("/oauth2/authorize")));
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", webappOAuthClientId());
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("code_challenge", params.codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("state", params.state);
  url.searchParams.set("scope", OAUTH_SCOPE);
  url.searchParams.set("resource", apiResourceIdentifier());
  return url.toString();
}

export async function exchangeCodeForTokens(params: {
  code: string;
  codeVerifier: string;
  redirectUri: string;
}): Promise<TokenResponse | null> {
  return requestToken(
    new URLSearchParams({
      client_id: webappOAuthClientId(),
      client_secret: webappOAuthClientSecret(),
      code: params.code,
      code_verifier: params.codeVerifier,
      grant_type: "authorization_code",
      redirect_uri: params.redirectUri,
      resource: apiResourceIdentifier(),
    }),
  );
}

/** Exchanges an authorization code for the webapp's own session payload (unencrypted). */
export async function completeOAuthCodeExchange(params: {
  code: string;
  codeVerifier: string;
  redirectUri: string;
}): Promise<WebappSessionPayload | null> {
  const tokens = await exchangeCodeForTokens(params);
  if (!tokens?.id_token) {
    return null;
  }
  const user = await resolveSessionUserFromTokens({ ...tokens, id_token: tokens.id_token });
  return buildSessionPayload(tokens, user);
}

/**
 * Refreshes the webapp's session payload using its stored refresh token.
 *
 * The `refresh_token` grant does not return a new `id_token` (per the
 * `oauth-provider` plugin), so the existing verified user claims carry over
 * unchanged — only the token pair rotates.
 */
export async function refreshSessionPayload(
  session: WebappSessionPayload,
): Promise<WebappSessionPayload | null> {
  const tokens = await requestRefreshedTokens(session.refreshToken);
  // Refresh grants often return only a new access_token; keep the existing refresh token.
  return buildSessionPayload(tokens, session.user, session.refreshToken);
}

export function encryptWebappSession(payload: WebappSessionPayload): Promise<string> {
  return encryptPayload(payload, SESSION_COOKIE_TTL_SECONDS);
}

export function decryptWebappSession(token: string): Promise<WebappSessionPayload | null> {
  return decryptPayload(token, webappSessionPayloadSchema);
}

export function encryptOAuthFlow(payload: OAuthFlowPayload): Promise<string> {
  return encryptPayload(payload, OAUTH_FLOW_TTL_SECONDS);
}

export function decryptOAuthFlow(token: string): Promise<OAuthFlowPayload | null> {
  return decryptPayload(token, oauthFlowPayloadSchema);
}

export function webappSessionCookieOptions(secure: boolean): CookieOptions {
  return { httpOnly: true, maxAge: SESSION_COOKIE_TTL_SECONDS, path: "/", sameSite: "lax", secure };
}

export function oauthFlowCookieOptions(secure: boolean): CookieOptions {
  return { httpOnly: true, maxAge: OAUTH_FLOW_TTL_SECONDS, path: "/", sameSite: "lax", secure };
}
