/**
 * OAuth Authentication Utilities for Chrome Extension (Better Auth AS on API).
 */

import { readJson } from "@bondery/helpers/boundary";
import { fetchWithDeadline } from "@bondery/helpers/http/fetch-with-deadline";
import { browser } from "wxt/browser";
import { config, getOAuthResource, getOAuthTokenUrl } from "../../config";
import { extLog } from "../log";
import type { StoredTokens } from "./token-response";
import { storedTokensSchema, tokenResponseSchema, toStoredTokens } from "./token-response";

interface TokenUser {
  email: string;
  id: string;
}

interface JwtClaims {
  email?: string;
  sub?: string;
}

/** Random bytes behind a PKCE code verifier. */
const CODE_VERIFIER_BYTES = 32;
/** A JWT is `header.payload.signature`. */
const JWT_PART_COUNT = 3;

function generateCodeVerifier(): string {
  const array = new Uint8Array(CODE_VERIFIER_BYTES);
  crypto.getRandomValues(array);
  return base64URLEncode(array);
}

async function generateCodeChallenge(verifier: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(verifier);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return base64URLEncode(new Uint8Array(hash));
}

function base64URLEncode(buffer: Uint8Array): string {
  let binary = "";
  for (const byte of buffer) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/gu, "-").replace(/\//gu, "_").replace(/[=]/gu, "");
}

const STORAGE_KEY = "bondery_auth_tokens";

async function setTokens(tokens: StoredTokens): Promise<void> {
  await browser.storage.local.set({ [STORAGE_KEY]: tokens });
}

async function getTokens(): Promise<StoredTokens | null> {
  const result = await browser.storage.local.get(STORAGE_KEY);
  // An entry that an older version wrote in another shape means signed out.
  return storedTokensSchema.safeParse(result[STORAGE_KEY]).data ?? null;
}

async function clearTokens(): Promise<void> {
  await browser.storage.local.remove(STORAGE_KEY);
}

async function isAuthenticated(): Promise<boolean> {
  const tokens = await getTokens();
  if (!tokens) {
    return false;
  }
  return tokens.expiresAt > Math.floor(Date.now() / 1000) + 60;
}

let refreshInFlight: Promise<StoredTokens | null> | null = null;

/**
 * Long for one small request, because the API rotates the refresh token. Giving up on an answer
 * that is on its way loses the new token and signs the user out.
 */
const TOKEN_TIMEOUT_MS = 30_000;

function buildTokenRequestBody(params: Record<string, string>): URLSearchParams {
  const body = new URLSearchParams({
    client_id: config.oauthClientId,
    resource: getOAuthResource(),
    ...params,
  });
  return body;
}

async function refreshAccessToken(): Promise<StoredTokens | null> {
  if (refreshInFlight !== null) {
    return refreshInFlight;
  }

  const promise = performTokenRefresh();
  refreshInFlight = promise.finally(() => {
    refreshInFlight = null;
  });
  return await promise;
}

async function performTokenRefresh(): Promise<StoredTokens | null> {
  const tokens = await getTokens();
  if (!tokens?.refreshToken) {
    return null;
  }

  try {
    const response = await fetchWithDeadline(
      getOAuthTokenUrl(),
      {
        body: buildTokenRequestBody({
          grant_type: "refresh_token",
          refresh_token: tokens.refreshToken,
        }),
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        method: "POST",
      },
      { timeoutMs: TOKEN_TIMEOUT_MS },
    );

    if (!response.ok) {
      extLog.error("[auth] Token refresh failed:", response.status);
      if (response.status >= 400 && response.status < 500) {
        await clearTokens();
      }
      return null;
    }

    const newTokens = toStoredTokens(
      await readJson(response, tokenResponseSchema, "token refresh"),
      tokens.refreshToken,
    );
    if (!newTokens) {
      return null;
    }

    await setTokens(newTokens);
    return newTokens;
  } catch (error) {
    extLog.error("[auth] Token refresh error:", error);
    return null;
  }
}

async function getAccessToken(): Promise<string | null> {
  const tokens = await getTokens();
  if (!tokens) {
    return null;
  }

  const now = Math.floor(Date.now() / 1000);
  const REFRESH_BUFFER_SECONDS = 300;

  if (tokens.expiresAt > now + REFRESH_BUFFER_SECONDS) {
    return tokens.accessToken;
  }

  const refreshed = await refreshAccessToken();
  return refreshed?.accessToken ?? null;
}

function isJwtPayload(value: unknown): value is JwtClaims {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function decodeJwtPayload(token: string): JwtClaims | null {
  try {
    const parts = token.split(".");
    if (parts.length !== JWT_PART_COUNT) {
      return null;
    }
    const [, payloadPart] = parts;
    if (!payloadPart) {
      return null;
    }
    const payload = payloadPart.replace(/-/gu, "+").replace(/_/gu, "/");
    const decoded = atob(payload);
    const parsed: unknown = JSON.parse(decoded);
    if (!isJwtPayload(parsed)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function getUserFromToken(token: string): TokenUser | null {
  const payload = decodeJwtPayload(token);
  if (!payload) {
    return null;
  }
  return {
    email: payload.email ?? "",
    id: payload.sub ?? "",
  };
}

async function exchangeCodeForTokens(
  code: string,
  codeVerifier: string,
  redirectUri: string,
): Promise<StoredTokens | null> {
  try {
    const response = await fetchWithDeadline(
      getOAuthTokenUrl(),
      {
        body: buildTokenRequestBody({
          code,
          code_verifier: codeVerifier,
          grant_type: "authorization_code",
          redirect_uri: redirectUri,
        }),
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        method: "POST",
      },
      { timeoutMs: TOKEN_TIMEOUT_MS },
    );

    if (!response.ok) {
      const errorData = await response.text();
      extLog.error("[auth] Code exchange failed:", response.status, errorData);
      return null;
    }

    const tokens = toStoredTokens(await readJson(response, tokenResponseSchema, "code exchange"));
    if (!tokens) {
      extLog.error("[auth] Code exchange gave no refresh token");
      return null;
    }

    await setTokens(tokens);
    return tokens;
  } catch (error) {
    extLog.error("[auth] Code exchange error:", error);
    return null;
  }
}

export type { StoredTokens } from "./token-response";
export type { TokenUser };
export {
  clearTokens,
  decodeJwtPayload,
  exchangeCodeForTokens,
  generateCodeChallenge,
  generateCodeVerifier,
  getAccessToken,
  getTokens,
  getUserFromToken,
  isAuthenticated,
  refreshAccessToken,
  setTokens,
};
