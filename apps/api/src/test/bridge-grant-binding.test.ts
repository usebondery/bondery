/**
 * One Bridge sign-in is one OAuth token family.
 * The family id is `authorizationCodeId` on the refresh token.
 * Revoking that family leaves a second grant for the same user usable.
 *
 * The client skips the consent screen so authorize returns the code.
 * Task V3 provisions the real Bridge client with consent required.
 */
import assert from "node:assert/strict";
import { randomBytes, randomInt } from "node:crypto";
import { after, before, describe, it } from "node:test";
import type { FastifyInstance } from "fastify";
import { loadTestEnv } from "./load-test-env.js";

loadTestEnv();

const { createTestApp } = await import("./create-test-app.js");
const { prisma } = await import("@bondery/db");
const { generateId } = await import("@bondery/helpers/ids");
const { OAUTH_PROVIDER_SCOPES, resolveApiResourceIdentifiers } = await import(
  "../lib/auth/auth-public.js"
);
const { resolveResourceId } = await import("../lib/bootstrap/provision-oauth-clients.js");
const { resolveOAuthGrantId, revokeOAuthGrant } = await import("../lib/bridge/grant.js");
const {
  RESOURCE,
  createNativeSession,
  createTestUser,
  decodeJwtPayload,
  deleteOAuthClientsAndUsers,
  extractCodeAndState,
  generatePkcePair,
} = await import("./auth-test-harness.js");

const REGISTERED_REDIRECT = "http://127.0.0.1/oauth/callback";
const CLIENT_ID = `bridge-grant-${generateId()}`;
const SCOPE = OAUTH_PROVIDER_SCOPES.join(" ");

interface TokenPair {
  access_token: string;
  refresh_token: string;
}

function loopbackRedirect(port: number): string {
  return `http://127.0.0.1:${port}/oauth/callback`;
}

function isTokenPair(value: unknown): value is TokenPair {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const record = value as { access_token?: unknown; refresh_token?: unknown };
  return typeof record.access_token === "string" && typeof record.refresh_token === "string";
}

async function provisionNativeClient(): Promise<void> {
  await prisma.oauthClient.upsert({
    create: {
      applicationType: "native",
      clientId: CLIENT_ID,
      clientSecret: null,
      grantTypes: ["authorization_code", "refresh_token"],
      id: generateId(),
      name: "Bridge grant-binding test client",
      public: true,
      redirectUris: [REGISTERED_REDIRECT],
      requirePKCE: true,
      responseTypes: ["code"],
      scopes: [...OAUTH_PROVIDER_SCOPES],
      skipConsent: true,
      tokenEndpointAuthMethod: "none",
      type: "native",
    },
    update: {
      applicationType: "native",
      disabled: false,
      grantTypes: ["authorization_code", "refresh_token"],
      public: true,
      redirectUris: [REGISTERED_REDIRECT],
      requirePKCE: true,
      responseTypes: ["code"],
      scopes: [...OAUTH_PROVIDER_SCOPES],
      skipConsent: true,
      tokenEndpointAuthMethod: "none",
      type: "native",
    },
    where: { clientId: CLIENT_ID },
  });

  for (const resourceId of resolveApiResourceIdentifiers()) {
    const existing = await prisma.oauthClientResource.findFirst({
      where: { clientId: CLIENT_ID, resourceId },
    });
    if (existing) {
      continue;
    }
    await prisma.oauthClientResource.create({
      data: { clientId: CLIENT_ID, id: generateId(), resourceId },
    });
  }
}

function authorizeUrl(port: number, challenge: string, state: string): string {
  const url = new URL("http://test/auth/oauth2/authorize");
  url.searchParams.set("client_id", CLIENT_ID);
  url.searchParams.set("code_challenge", challenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("redirect_uri", loopbackRedirect(port));
  url.searchParams.set("resource", RESOURCE);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", SCOPE);
  url.searchParams.set("state", state);
  return `${url.pathname}?${url.searchParams.toString()}`;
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
  const { code, state: returnedState } = extractCodeAndState(location);
  assert.equal(returnedState, state);

  const tokenResponse = await app.inject({
    headers: { "content-type": "application/x-www-form-urlencoded" },
    method: "POST",
    payload: new URLSearchParams({
      client_id: CLIENT_ID,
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
  assert.ok(isTokenPair(tokens), `token response missing tokens: ${tokenResponse.body}`);
  if (!isTokenPair(tokens)) {
    throw new Error("token response missing tokens");
  }
  return tokens;
}

function waitForNextSecond(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 1100);
  });
}

function refresh(app: FastifyInstance, refreshToken: string) {
  return app.inject({
    headers: { "content-type": "application/x-www-form-urlencoded" },
    method: "POST",
    payload: new URLSearchParams({
      client_id: CLIENT_ID,
      grant_type: "refresh_token",
      refresh_token: refreshToken,
      resource: RESOURCE,
    }).toString(),
    url: "/auth/oauth2/token",
  });
}

describe("bridge oauth grant binding", () => {
  let app: FastifyInstance | undefined;
  const createdUserIds: string[] = [];

  before(async () => {
    await resolveResourceId();
    await provisionNativeClient();
    app = await createTestApp();
  });

  after(async () => {
    await app?.close();
    await deleteOAuthClientsAndUsers([CLIENT_ID], createdUserIds);
  });

  it("keeps authorizationCodeId across rotation and revokes only that family", async () => {
    assert.ok(app);
    if (!app) {
      throw new Error("test app was not created");
    }
    const user = await createTestUser("Bridge Grant");
    createdUserIds.push(user.id);
    const sessionToken = await createNativeSession(user.id);
    const port = randomInt(1024, 65_535);

    const first = await issueTokens(app, sessionToken, port);
    const payload = decodeJwtPayload(first.access_token);
    const { client_id: clientId, sid } = payload;
    assert.equal(typeof sid, "string");
    assert.equal(typeof clientId, "string");
    if (typeof sid !== "string" || typeof clientId !== "string") {
      throw new Error("access token is missing sid or client_id");
    }
    assert.ok(sid.length > 0);
    assert.equal(clientId, CLIENT_ID);

    const grantA = await resolveOAuthGrantId({ clientId: CLIENT_ID, sid });
    assert.equal(typeof grantA, "string");
    assert.ok(grantA);
    if (!grantA) {
      throw new Error("grant id was not resolved");
    }

    const refreshed = await refresh(app, first.refresh_token);
    assert.equal(refreshed.statusCode, 200, `first refresh failed: ${refreshed.body}`);
    const second: unknown = refreshed.json();
    assert.ok(isTokenPair(second));
    if (!isTokenPair(second)) {
      throw new Error("first refresh returned no tokens");
    }
    const rotated = await refresh(app, second.refresh_token);
    assert.equal(rotated.statusCode, 200, `second refresh failed: ${rotated.body}`);
    const third: unknown = rotated.json();
    assert.ok(isTokenPair(third));
    if (!isTokenPair(third)) {
      throw new Error("second refresh returned no tokens");
    }

    assert.equal(await resolveOAuthGrantId({ clientId: CLIENT_ID, sid }), grantA);

    // The provider stores refresh `createdAt` at whole-second resolution.
    // The second grant has to start in a later second to be the newest row.
    await waitForNextSecond();
    const other = await issueTokens(app, sessionToken, port);
    const grantB = await resolveOAuthGrantId({ clientId: CLIENT_ID, sid });
    assert.notEqual(grantB, grantA);
    assert.equal(typeof grantB, "string");

    await revokeOAuthGrant(grantA);

    const revokedRefresh = await refresh(app, third.refresh_token);
    assert.equal(
      (revokedRefresh.json() as { error?: string }).error,
      "invalid_grant",
      `revoked family refresh: ${revokedRefresh.statusCode} ${revokedRefresh.body}`,
    );

    const surviving = await refresh(app, other.refresh_token);
    assert.equal(surviving.statusCode, 200, `second grant refresh failed: ${surviving.body}`);
  });
});
