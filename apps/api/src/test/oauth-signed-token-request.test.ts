/**
 * `private_key_jwt` token requests against a real Postgres. ChatGPT and Gemini sign in this way.
 * Needs the same migrated database as `auth-integration.test.ts`. Run via `test:auth`.
 */

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";
import type { FastifyInstance } from "fastify";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { loadTestEnv } from "./load-test-env.js";

loadTestEnv();

const { createTestApp } = await import("./create-test-app.js");
const { prisma } = await import("@bondery/db");
const { resolveResourceId, upsertMcpResources } = await import(
  "../lib/bootstrap/provision-oauth-clients.js"
);
const {
  MCP_RESOURCE,
  REDIRECT_URI,
  createNativeSession,
  createTestUser,
  deleteOAuthClientsAndUsers,
  generatePkcePair,
  provisionMcpTestClient,
} = await import("./auth-test-harness.js");

const CLIENT_ID = "test-signed-token-client";

describe("signed token requests", () => {
  let app: FastifyInstance;
  let privateKey: CryptoKey;
  let sessionToken: string;
  let tokenEndpoint: string;
  let userId: string;

  before(async () => {
    await resolveResourceId();
    await upsertMcpResources();
    await provisionMcpTestClient(CLIENT_ID, null);
    const pair = await generateKeyPair("RS256");
    ({ privateKey } = pair);
    const key = { ...(await exportJWK(pair.publicKey)), alg: "RS256", kid: "k1", use: "sig" };
    await prisma.oauthClient.update({
      data: {
        jwks: JSON.stringify({ keys: [key] }),
        public: false,
        tokenEndpointAuthMethod: "private_key_jwt",
      },
      where: { clientId: CLIENT_ID },
    });
    app = await createTestApp();
    const metadata = await app.inject({
      method: "GET",
      url: "/.well-known/oauth-authorization-server/auth",
    });
    ({ token_endpoint: tokenEndpoint } = metadata.json() as { token_endpoint: string });
    const user = await createTestUser();
    userId = user.id;
    sessionToken = await createNativeSession(user.id);
  });

  after(async () => {
    await app.close();
    await deleteOAuthClientsAndUsers([CLIENT_ID], [userId]);
  });

  /** Signs in for a fresh code, then redeems it with an assertion that carries `jti`. */
  async function redeemWithAssertion(jti: string) {
    const { challenge, verifier } = generatePkcePair();
    const query = new URLSearchParams({
      client_id: CLIENT_ID,
      code_challenge: challenge,
      code_challenge_method: "S256",
      redirect_uri: REDIRECT_URI,
      resource: MCP_RESOURCE,
      response_type: "code",
      scope: "mcp:read mcp:write offline_access",
      state: "signed",
    });
    const authorized = await app.inject({
      headers: { authorization: `Bearer ${sessionToken}` },
      method: "GET",
      url: `/auth/oauth2/authorize?${query}`,
    });
    const code = new URL(String(authorized.headers.location)).searchParams.get("code");
    assert.ok(code, `authorize must return a code: ${authorized.headers.location}`);

    const assertion = await new SignJWT({ jti })
      .setProtectedHeader({ alg: "RS256", kid: "k1" })
      .setIssuer(CLIENT_ID)
      .setSubject(CLIENT_ID)
      .setAudience(tokenEndpoint)
      .setIssuedAt()
      .setExpirationTime("1m")
      .sign(privateKey);

    return app.inject({
      headers: { "content-type": "application/x-www-form-urlencoded" },
      method: "POST",
      payload: new URLSearchParams({
        client_assertion: assertion,
        client_assertion_type: "urn:ietf:params:oauth:client-assertion-type:jwt-bearer",
        client_id: CLIENT_ID,
        code,
        code_verifier: verifier,
        grant_type: "authorization_code",
        redirect_uri: REDIRECT_URI,
        resource: MCP_RESOURCE,
      }).toString(),
      url: "/auth/oauth2/token",
    });
  }

  it("issues tokens for a valid signature", async () => {
    const response = await redeemWithAssertion(randomUUID());
    assert.equal(response.statusCode, 200, response.body);
    const tokens = response.json() as { access_token?: string; refresh_token?: string };
    assert.ok(tokens.access_token);
    assert.ok(tokens.refresh_token);
  });

  it("refuses a replayed assertion id", async () => {
    const jti = randomUUID();
    assert.equal((await redeemWithAssertion(jti)).statusCode, 200);
    const replay = await redeemWithAssertion(jti);
    assert.equal(replay.statusCode, 400, replay.body);
    assert.ok(replay.body.includes("jti has already been used"), replay.body);
  });
});
