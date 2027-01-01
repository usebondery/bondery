import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { NextRequest } from "next/server";
import { WEBAPP_SESSION_COOKIE } from "../constants.js";
import { encryptWebappSession } from "../oauthClient.server.js";
import { updateSession } from "../proxy.js";

const ENV = {
  BONDERY_PRIVATE_WEBAPP_OAUTH_CLIENT_SECRET: "test-client-secret",
  BONDERY_PRIVATE_WEBAPP_SESSION_SECRET: "test-session-secret",
  BONDERY_PUBLIC_API_URL: "https://api.example.test",
  BONDERY_PUBLIC_WEBAPP_OAUTH_CLIENT_ID: "test-client",
};

/** The cookie that the proxy sets for a session whose refresh is refused, or undefined. */
async function cookieAfterRefusedRefresh(secondsLeft: number) {
  mock.method(globalThis, "fetch", async () =>
    Response.json({ error: "invalid_grant" }, { status: 400 }),
  );
  const cookie = await encryptWebappSession({
    accessToken: "access-1",
    accessTokenExpiresAt: Math.floor(Date.now() / 1000) + secondsLeft,
    refreshToken: "refresh-1",
    user: { email: "ada@example.com", emailVerified: true, id: "user-1", image: null, name: "Ada" },
  });
  const request = new NextRequest("https://app.example.test/app/home", {
    headers: { cookie: `${WEBAPP_SESSION_COOKIE}=${cookie}` },
  });
  return (await updateSession(request)).cookies.get(WEBAPP_SESSION_COOKIE);
}

describe("updateSession with a refused refresh", () => {
  const previous = { ...process.env };

  beforeEach(() => {
    Object.assign(process.env, ENV);
  });

  afterEach(() => {
    mock.restoreAll();
    process.env = { ...previous };
  });

  it("keeps the session while the access token works, so the API can say why it ended", async () => {
    assert.equal(await cookieAfterRefusedRefresh(60), undefined);
  });

  it("removes the session when the access token has expired too", async () => {
    assert.equal((await cookieAfterRefusedRefresh(-1))?.value, "");
  });
});
