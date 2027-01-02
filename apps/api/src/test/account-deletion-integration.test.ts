/**
 * What a credential answers after its account was deleted. Same requirements as
 * `auth-integration.test.ts`: a clean, migrated Postgres in `DATABASE_URL`, and Redis.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import type { FastifyInstance } from "fastify";
import { loadTestEnv } from "./load-test-env.js";

loadTestEnv();

const { createTestApp } = await import("./create-test-app.js");
const { prisma } = await import("@bondery/db");
const { auth } = await import("../lib/auth/index.js");
const { requireDatabaseUrl } = await import("../lib/data/database-url.js");
const { startBoss, stopBoss } = await import("../lib/jobs/boss.js");
const { ensureJobQueues } = await import("../lib/jobs/schedules.js");
const { deleteUserWithTeardown } = await import("../lib/auth/delete-user.js");
const { resolveResourceId, provisionWebappClient } = await import(
  "../lib/bootstrap/provision-oauth-clients.js"
);
const {
  RESOURCE,
  authorize,
  createNativeSession,
  createTestUser,
  exchangeCode,
  extractCodeAndState,
  generatePkcePair,
  refreshToken,
} = await import("./auth-test-harness.js");

describe("credentials of a deleted account", () => {
  let app: FastifyInstance;

  before(async () => {
    await provisionWebappClient(await resolveResourceId());
    await startBoss(requireDatabaseUrl());
    await ensureJobQueues({ isCarddavEnabled: false });
    app = await createTestApp();
  });

  after(async () => {
    await app.close();
    await stopBoss();
  });

  /** Status and error code of a request with this bearer token. */
  async function answerTo(token: string): Promise<[number, string | undefined]> {
    const response = await app.inject({
      headers: { authorization: `Bearer ${token}` },
      method: "GET",
      url: "/me/session",
    });
    const body = response.json() as { error?: { code: string } };
    return [response.statusCode, body.error?.code];
  }

  async function newTokens(userId: string) {
    const { challenge, verifier } = generatePkcePair();
    const response = await authorize(app, await createNativeSession(userId), {
      challenge,
      resource: RESOURCE,
      state: "state-deleted",
    });
    const { code } = extractCodeAndState(response.headers.location as string);
    const tokens = await exchangeCode(app, { code, codeVerifier: verifier, resource: RESOURCE });
    return tokens.json() as { access_token: string; refresh_token: string };
  }

  it("names the deletion to the holder of a valid access token only", async () => {
    const user = await createTestUser();
    const tokens = await newTokens(user.id);
    assert.equal((await answerTo(tokens.access_token))[0], 200);

    await deleteUserWithTeardown({ email: user.email, id: user.id });

    assert.deepEqual(await answerTo(tokens.access_token), [401, "account_deleted"]);

    // Without the signature of this server the answer says nothing about the account.
    const [header, payload] = tokens.access_token.split(".");
    const forged = `${header}.${payload}.${"A".repeat(86)}`;
    assert.deepEqual(await answerTo(forged), [401, "auth_required"]);
  });

  it("names the deletion when two requests delete the same account", async () => {
    const user = await createTestUser();
    const deletion = () => deleteUserWithTeardown({ email: user.email, id: user.id });

    await deletion();

    await assert.rejects(deletion(), { code: "account_deleted" });
  });

  it("leaves no token that can be refreshed", async () => {
    const user = await createTestUser();
    const tokens = await newTokens(user.id);

    await deleteUserWithTeardown({ email: user.email, id: user.id });

    assert.notEqual((await refreshToken(app, tokens.refresh_token, RESOURCE)).statusCode, 200);
    assert.equal(await prisma.oauthRefreshToken.count({ where: { userId: user.id } }), 0);
  });

  it("ends a session that Redis still holds", async () => {
    const user = await createTestUser();
    const { internalAdapter } = await auth.$context;
    const { token } = await internalAdapter.createSession(user.id);
    assert.equal((await answerTo(token))[0], 200);

    await deleteUserWithTeardown({ email: user.email, id: user.id });

    assert.deepEqual(await answerTo(token), [401, "auth_required"]);
  });
});
