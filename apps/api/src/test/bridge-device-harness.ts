/**
 * OAuth token issue and Bridge headers for the device and run route tests.
 */
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { MIN_BRIDGE_VERSION } from "@bondery/helpers";
import { BRIDGE_OAUTH_CLIENT_ID } from "@bondery/helpers/env/oauth-client-ids";
import type { FastifyInstance } from "fastify";
import { loadTestEnv } from "./load-test-env.js";

loadTestEnv();

const { OAUTH_PROVIDER_SCOPES, resolveApiResourceIdentifiers } = await import(
  "../lib/auth/auth-public.js"
);
const { registerAuthRoutes } = await import("../lib/auth/routes.js");
const { registerDefaultNotFoundHandler } = await import("../lib/platform/rate-limit.js");
const { RESOURCE, extractCodeAndState, generatePkcePair } = await import("./auth-test-harness.js");

const SCOPE = OAUTH_PROVIDER_SCOPES.join(" ");
const HOUR_MS = 60 * 60 * 1000;

interface TokenPair {
  access_token: string;
  refresh_token: string;
}

interface ErrorBody {
  error: {
    code: string;
    details?: {
      lastRunDeviceName?: string;
      lastRunStartedAt?: string;
      nextAllowedAt?: string;
    };
  };
}

interface DeviceBody {
  device: {
    id: string;
    installId: string;
    name: string;
    signedOutAt: string | null;
  };
}

interface RunBody {
  run: {
    discovered: number;
    errorCode: string | null;
    id: string;
    status: string;
  };
}

function loopbackRedirect(port: number): string {
  return `http://127.0.0.1:${port}/oauth/callback`;
}

function isTokenPair(value: unknown): value is TokenPair {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const row = value as { access_token?: unknown; refresh_token?: unknown };
  return typeof row.access_token === "string" && typeof row.refresh_token === "string";
}

function errorBody(response: { json: () => unknown }): ErrorBody {
  return response.json() as ErrorBody;
}

function bridgeHeaders(accessToken: string, deviceId?: string): Record<string, string> {
  const headers: Record<string, string> = {
    authorization: `Bearer ${accessToken}`,
    "x-bondery-bridge-version": MIN_BRIDGE_VERSION,
  };
  if (deviceId) {
    headers["x-bondery-bridge-device"] = deviceId;
  }
  return headers;
}

function authorizeUrl(port: number, challenge: string, state: string): string {
  const url = new URL("http://test/auth/oauth2/authorize");
  url.searchParams.set("client_id", BRIDGE_OAUTH_CLIENT_ID);
  url.searchParams.set("code_challenge", challenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("redirect_uri", loopbackRedirect(port));
  url.searchParams.set("resource", RESOURCE);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", SCOPE);
  url.searchParams.set("state", state);
  return `${url.pathname}?${url.searchParams.toString()}`;
}

function codeFromConsent(response: {
  body: string;
  headers: { location?: unknown };
  statusCode: number;
}): { code: string; state: string } {
  if (response.statusCode === 302 && typeof response.headers.location === "string") {
    return extractCodeAndState(response.headers.location);
  }
  const payload: unknown = JSON.parse(response.body);
  assert.equal(typeof payload, "object");
  assert.ok(payload);
  if (typeof payload !== "object" || payload === null) {
    throw new Error("consent response is empty");
  }
  const { url } = payload as { url?: unknown };
  assert.equal(typeof url, "string", `consent did not return a redirect: ${response.body}`);
  if (typeof url !== "string") {
    throw new Error("consent did not return a redirect");
  }
  return extractCodeAndState(url);
}

function authorizationCode(location: string): { code: string; state: string } | null {
  const url = new URL(location, "http://127.0.0.1");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state) {
    return null;
  }
  return { code, state };
}

async function consentForCode(
  app: FastifyInstance,
  sessionToken: string,
  location: string,
): Promise<{ code: string; state: string }> {
  const queryStart = location.indexOf("?");
  assert.ok(queryStart >= 0, `consent redirect has no query: ${location}`);
  const oauthQuery = location.slice(queryStart + 1);
  const consentResponse = await app.inject({
    headers: {
      authorization: `Bearer ${sessionToken}`,
      "content-type": "application/json",
    },
    method: "POST",
    payload: JSON.stringify({ accept: true, oauth_query: oauthQuery }),
    url: "/auth/oauth2/consent",
  });
  assert.ok(
    consentResponse.statusCode === 200 || consentResponse.statusCode === 302,
    `consent failed: ${consentResponse.statusCode} ${consentResponse.body}`,
  );
  return codeFromConsent(consentResponse);
}

async function createBridgeApp(): Promise<FastifyInstance> {
  const { buildApp } = await import("../build-app.js");
  const app = await buildApp();
  registerDefaultNotFoundHandler(app);
  await registerAuthRoutes(app);
  await app.ready();
  return app;
}

async function issueTokens(
  app: FastifyInstance,
  sessionToken: string,
  port: number,
): Promise<TokenPair> {
  const { challenge, verifier } = generatePkcePair();
  const state = randomBytes(8).toString("hex");
  const authorizeResponse = await app.inject({
    headers: { authorization: `Bearer ${sessionToken}` },
    method: "GET",
    url: authorizeUrl(port, challenge, state),
  });
  assert.equal(
    authorizeResponse.statusCode,
    302,
    `authorize failed: ${authorizeResponse.statusCode} ${authorizeResponse.body}`,
  );
  const { location } = authorizeResponse.headers;
  assert.equal(typeof location, "string");
  if (typeof location !== "string") {
    throw new Error("authorize redirect is missing");
  }
  const approved = authorizationCode(location);
  const issued = approved ?? (await consentForCode(app, sessionToken, location));
  assert.equal(issued.state, state);
  const tokenResponse = await app.inject({
    headers: { "content-type": "application/x-www-form-urlencoded" },
    method: "POST",
    payload: new URLSearchParams({
      client_id: BRIDGE_OAUTH_CLIENT_ID,
      code: issued.code,
      code_verifier: verifier,
      grant_type: "authorization_code",
      redirect_uri: loopbackRedirect(port),
      resource: RESOURCE,
    }).toString(),
    url: "/auth/oauth2/token",
  });
  assert.equal(tokenResponse.statusCode, 200, `token exchange failed: ${tokenResponse.body}`);
  const tokens: unknown = tokenResponse.json();
  assert.ok(isTokenPair(tokens), `token response missing tokens: ${tokenResponse.body}`);
  if (!isTokenPair(tokens)) {
    throw new Error("token response missing tokens");
  }
  return tokens;
}

export type { DeviceBody, RunBody, TokenPair };
export {
  bridgeHeaders,
  createBridgeApp,
  errorBody,
  HOUR_MS,
  issueTokens,
  RESOURCE,
  resolveApiResourceIdentifiers,
};
