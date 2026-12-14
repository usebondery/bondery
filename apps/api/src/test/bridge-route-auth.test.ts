/**
 * The real Bridge client is public, native, and requires consent.
 * Loopback redirects may use any port. Better Auth strips that port when
 * applicationType is not web.
 */
import assert from "node:assert/strict";
import { randomBytes, randomInt } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { prisma } from "@bondery/db";
import { MIN_BRIDGE_VERSION } from "@bondery/helpers";
import { BRIDGE_OAUTH_CLIENT_ID } from "@bondery/helpers/env/oauth-client-ids";
import type { FastifyInstance } from "fastify";
import { bridgeDeviceId } from "../lib/bridge/device-header.js";
import { loadTestEnv } from "./load-test-env.js";

loadTestEnv();

const { buildApp } = await import("../build-app.js");
const { OAUTH_PROVIDER_SCOPES, resolveApiResourceIdentifiers } = await import(
  "../lib/auth/auth-public.js"
);
const { provisionBridgeClient, provisionWebappClient, resolveResourceId } = await import(
  "../lib/bootstrap/provision-oauth-clients.js"
);
const { registerAuthRoutes } = await import("../lib/auth/routes.js");
const { bridgeRoutes } = await import("../lib/platform/route-areas.js");
const { registerDefaultNotFoundHandler } = await import("../lib/platform/rate-limit.js");
const {
  CLIENT_ID,
  CLIENT_SECRET,
  REDIRECT_URI,
  RESOURCE,
  createNativeSession,
  createTestUser,
  deleteOAuthClientsAndUsers,
  extractCodeAndState,
  generatePkcePair,
} = await import("./auth-test-harness.js");

const REGISTERED_REDIRECT = "http://127.0.0.1/oauth/callback";
const SCOPE = OAUTH_PROVIDER_SCOPES.join(" ");
const PROBE_URL = "/bridge/probe";

interface TokenPair {
  access_token: string;
}

interface BridgeClientSnapshot {
  applicationType: string | null;
  clientSecret: string | null;
  disabled: boolean;
  grantTypes: string[];
  public: boolean | null;
  redirectUris: string[];
  requirePKCE: boolean | null;
  resourceIds: string[];
  responseTypes: string[];
  scopes: string[];
  skipConsent: boolean | null;
  tokenEndpointAuthMethod: string | null;
  type: string | null;
  updatedAt: Date | null;
}

function loopbackRedirect(port: number): string {
  return `http://127.0.0.1:${port}/oauth/callback`;
}

function isTokenPair(value: unknown): value is TokenPair {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  return typeof (value as { access_token?: unknown }).access_token === "string";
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

async function createBridgeTestApp(): Promise<FastifyInstance> {
  const app = await buildApp();
  registerDefaultNotFoundHandler(app);
  await registerAuthRoutes(app);
  await app.register(
    bridgeRoutes(async (fastify) => {
      fastify.get("/probe", async (request) => ({
        clientId: request.authUser?.clientId ?? null,
        deviceId: bridgeDeviceId(request),
      }));
    }),
    { prefix: "/bridge" },
  );
  await app.ready();
  return app;
}

async function snapshotBridgeClient(): Promise<BridgeClientSnapshot> {
  const row = await prisma.oauthClient.findUnique({
    select: {
      applicationType: true,
      clientSecret: true,
      disabled: true,
      grantTypes: true,
      public: true,
      redirectUris: true,
      requirePKCE: true,
      responseTypes: true,
      scopes: true,
      skipConsent: true,
      tokenEndpointAuthMethod: true,
      type: true,
      updatedAt: true,
    },
    where: { clientId: BRIDGE_OAUTH_CLIENT_ID },
  });
  assert.ok(row, "Bridge OAuth client is missing");
  if (!row) {
    throw new Error("Bridge OAuth client is missing");
  }
  const links = await prisma.oauthClientResource.findMany({
    orderBy: { resourceId: "asc" },
    select: { resourceId: true },
    where: { clientId: BRIDGE_OAUTH_CLIENT_ID },
  });
  return { ...row, resourceIds: links.map((link) => link.resourceId) };
}

function codeFromConsent(response: {
  body: string;
  headers: { location?: unknown };
  statusCode: number;
}): {
  code: string;
  state: string;
} {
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

async function issueBridgeToken(
  app: FastifyInstance,
  sessionToken: string,
  port: number,
): Promise<string> {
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
  const { code, state: returnedState } = codeFromConsent(consentResponse);
  assert.equal(returnedState, state);

  const tokenResponse = await app.inject({
    headers: { "content-type": "application/x-www-form-urlencoded" },
    method: "POST",
    payload: new URLSearchParams({
      client_id: BRIDGE_OAUTH_CLIENT_ID,
      code,
      code_verifier: verifier,
      grant_type: "authorization_code",
      redirect_uri: loopbackRedirect(port),
      resource: RESOURCE,
    }).toString(),
    url: "/auth/oauth2/token",
  });
  assert.equal(tokenResponse.statusCode, 200, `token exchange failed: ${tokenResponse.body}`);
  const tokens: unknown = tokenResponse.json();
  assert.ok(isTokenPair(tokens), `token response missing access_token: ${tokenResponse.body}`);
  if (!isTokenPair(tokens)) {
    throw new Error("token response missing access_token");
  }
  return tokens.access_token;
}

async function issueWebappToken(app: FastifyInstance, sessionToken: string): Promise<string> {
  const { challenge, verifier } = generatePkcePair();
  const state = randomBytes(8).toString("hex");
  const url = new URL("http://test/auth/oauth2/authorize");
  url.searchParams.set("client_id", CLIENT_ID);
  url.searchParams.set("code_challenge", challenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("redirect_uri", REDIRECT_URI);
  url.searchParams.set("resource", RESOURCE);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", SCOPE);
  url.searchParams.set("state", state);
  const authorizeResponse = await app.inject({
    headers: { authorization: `Bearer ${sessionToken}` },
    method: "GET",
    url: `${url.pathname}?${url.searchParams.toString()}`,
  });
  assert.equal(
    authorizeResponse.statusCode,
    302,
    `webapp authorize failed: ${authorizeResponse.statusCode} ${authorizeResponse.body}`,
  );
  const { location } = authorizeResponse.headers;
  assert.equal(typeof location, "string");
  if (typeof location !== "string") {
    throw new Error("webapp authorize redirect is missing");
  }
  const { code } = extractCodeAndState(location);
  const tokenResponse = await app.inject({
    headers: { "content-type": "application/x-www-form-urlencoded" },
    method: "POST",
    payload: new URLSearchParams({
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
      code,
      code_verifier: verifier,
      grant_type: "authorization_code",
      redirect_uri: REDIRECT_URI,
      resource: RESOURCE,
    }).toString(),
    url: "/auth/oauth2/token",
  });
  assert.equal(
    tokenResponse.statusCode,
    200,
    `webapp token exchange failed: ${tokenResponse.body}`,
  );
  const tokens: unknown = tokenResponse.json();
  assert.ok(isTokenPair(tokens));
  if (!isTokenPair(tokens)) {
    throw new Error("webapp token response missing access_token");
  }
  return tokens.access_token;
}

describe("bridge route auth", () => {
  let app: FastifyInstance | undefined;
  const createdUserIds: string[] = [];

  before(async () => {
    await resolveResourceId();
    const resourceIds = resolveApiResourceIdentifiers();
    await provisionBridgeClient(resourceIds);
    await provisionWebappClient(resourceIds);
    app = await createBridgeTestApp();
  });

  after(async () => {
    await app?.close();
    await deleteOAuthClientsAndUsers([], createdUserIds);
  });

  it("provisions the Bridge client twice without a second write", async () => {
    const resourceIds = resolveApiResourceIdentifiers();
    await provisionBridgeClient(resourceIds);
    const first = await snapshotBridgeClient();
    await provisionBridgeClient(resourceIds);
    const second = await snapshotBridgeClient();
    assert.deepEqual(second, first);
    assert.deepEqual(first.redirectUris, [REGISTERED_REDIRECT]);
    assert.equal(first.type, "native");
    assert.equal(first.applicationType, "native");
    assert.equal(first.public, true);
    assert.equal(first.clientSecret, null);
    assert.equal(first.requirePKCE, true);
    assert.equal(first.skipConsent, false);
    assert.equal(first.tokenEndpointAuthMethod, "none");
    assert.equal(first.disabled, false);
  });

  it("accepts a Bridge loopback token and rejects a webapp token", async () => {
    assert.ok(app);
    if (!app) {
      throw new Error("test app was not created");
    }
    const user = await createTestUser("Bridge Route");
    createdUserIds.push(user.id);
    const sessionToken = await createNativeSession(user.id);
    const port = randomInt(1024, 65_535);
    const bridgeToken = await issueBridgeToken(app, sessionToken, port);
    const registered = await app.inject({
      headers: {
        authorization: `Bearer ${bridgeToken}`,
        "content-type": "application/json",
        "x-bondery-bridge-version": MIN_BRIDGE_VERSION,
      },
      method: "POST",
      payload: {
        appVersion: MIN_BRIDGE_VERSION,
        installId: "018f6c8a-6c3e-7b2a-9c1d-4e5f60718294",
        name: "Probe Mac",
        platform: "macos",
      },
      url: "/bridge/devices",
    });
    assert.equal(registered.statusCode, 201, registered.body);
    const deviceId = (registered.json() as { device: { id: string } }).device.id;

    const accepted = await app.inject({
      headers: {
        authorization: `Bearer ${bridgeToken}`,
        "x-bondery-bridge-device": deviceId,
        "x-bondery-bridge-version": MIN_BRIDGE_VERSION,
      },
      method: "GET",
      url: PROBE_URL,
    });
    assert.equal(accepted.statusCode, 200, accepted.body);
    assert.deepEqual(accepted.json(), { clientId: BRIDGE_OAUTH_CLIENT_ID, deviceId });

    const withoutDevice = await app.inject({
      headers: {
        authorization: `Bearer ${bridgeToken}`,
        "x-bondery-bridge-version": MIN_BRIDGE_VERSION,
      },
      method: "GET",
      url: PROBE_URL,
    });
    assert.equal(withoutDevice.statusCode, 401, withoutDevice.body);
    assert.equal(
      (withoutDevice.json() as { error: { code: string } }).error.code,
      "bridge_device_required",
    );

    const webappToken = await issueWebappToken(app, sessionToken);
    const rejected = await app.inject({
      headers: {
        authorization: `Bearer ${webappToken}`,
        "x-bondery-bridge-version": MIN_BRIDGE_VERSION,
      },
      method: "GET",
      url: PROBE_URL,
    });
    assert.equal(rejected.statusCode, 403, rejected.body);
    assert.equal(
      (rejected.json() as { error: { code: string } }).error.code,
      "bridge_client_forbidden",
    );

    const missingVersion = await app.inject({
      headers: { authorization: `Bearer ${bridgeToken}` },
      method: "GET",
      url: PROBE_URL,
    });
    assert.equal(missingVersion.statusCode, 426, missingVersion.body);
    assert.equal(
      (missingVersion.json() as { error: { code: string } }).error.code,
      "bridge_outdated",
    );

    const oldVersion = await app.inject({
      headers: {
        authorization: `Bearer ${bridgeToken}`,
        "x-bondery-bridge-version": "0.0.1",
      },
      method: "GET",
      url: PROBE_URL,
    });
    assert.equal(oldVersion.statusCode, 426, oldVersion.body);
    const oldBody = oldVersion.json() as {
      error: { code: string; details: { minVersion: string } };
    };
    assert.equal(oldBody.error.code, "bridge_outdated");
    assert.equal(oldBody.error.details.minVersion, MIN_BRIDGE_VERSION);
  });
});
