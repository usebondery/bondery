import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import {
  completeOAuthCodeExchange,
  decryptOAuthFlow,
  decryptWebappSession,
  encryptOAuthFlow,
  encryptWebappSession,
  refreshSessionPayload,
  type WebappSessionPayload,
} from "../oauthClient.server.js";

const ENV = {
  BONDERY_PRIVATE_WEBAPP_OAUTH_CLIENT_SECRET: "test-client-secret",
  BONDERY_PRIVATE_WEBAPP_SESSION_SECRET: "test-session-secret",
  BONDERY_PUBLIC_API_URL: "https://api.example.test",
  BONDERY_PUBLIC_WEBAPP_OAUTH_CLIENT_ID: "test-client",
};

const SESSION: WebappSessionPayload = {
  accessToken: "access-1",
  accessTokenExpiresAt: 1_900_000_000,
  refreshToken: "refresh-1",
  user: { email: "ada@example.com", emailVerified: true, id: "user-1", image: null, name: "Ada" },
};

const EXCHANGE = { code: "code", codeVerifier: "verifier", redirectUri: "https://app.test/cb" };

function answerToken(body: unknown) {
  return mock.method(globalThis, "fetch", async () => Response.json(body));
}

describe("webapp OAuth session", () => {
  const previous = { ...process.env };

  beforeEach(() => {
    Object.assign(process.env, ENV);
  });

  afterEach(() => {
    mock.restoreAll();
    process.env = { ...previous };
  });

  it("gives no session for a 200 without an access token", async () => {
    for (const body of [{ error: "invalid_grant" }, { access_token: "" }, { access_token: 7 }]) {
      const request = answerToken(body);
      assert.equal(await completeOAuthCodeExchange(EXCHANGE), null);
      assert.equal(await refreshSessionPayload(SESSION), null);
      assert.equal(request.mock.callCount(), 2, "only the token endpoint is called");
      mock.restoreAll();
    }
  });

  it("keeps the refresh token when a refresh sends none", async () => {
    answerToken({ access_token: "access-2", expires_in: 60 });

    const next = await refreshSessionPayload(SESSION);
    assert.equal(next?.accessToken, "access-2");
    assert.equal(next?.refreshToken, "refresh-1");
  });

  it("reads its own cookies", async () => {
    const flow = { codeVerifier: "verifier", redirectTo: null, state: "state" };
    assert.deepEqual(await decryptWebappSession(await encryptWebappSession(SESSION)), SESSION);
    assert.deepEqual(await decryptOAuthFlow(await encryptOAuthFlow(flow)), flow);
  });

  it("refuses a cookie of another shape", async () => {
    const flow = await encryptOAuthFlow({ codeVerifier: "v", redirectTo: null, state: "s" });
    assert.equal(await decryptWebappSession(flow), null);
    assert.equal(await decryptOAuthFlow(await encryptWebappSession(SESSION)), null);
  });
});
