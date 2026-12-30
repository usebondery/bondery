import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "node:test";
import { grantedMcpScope, redirectLeavesPage, submitOAuthConsent } from "./oauth-consent-submit.js";

const NO_REDIRECT_MESSAGE = /no redirect URL/u;
const requested = ["openid", "profile", "email", "offline_access", "mcp:read", "mcp:write"];

describe("grantedMcpScope", () => {
  it("drops mcp:write for read-only access", () => {
    assert.equal(
      grantedMcpScope(requested, "read"),
      "openid profile email offline_access mcp:read",
    );
  });

  it("keeps mcp:write for full access", () => {
    assert.equal(grantedMcpScope(requested, "full"), requested.join(" "));
  });

  it("never adds a scope that the client did not request", () => {
    assert.equal(grantedMcpScope(["openid", "mcp:read"], "full"), "openid mcp:read");
  });
});

describe("redirectLeavesPage", () => {
  it("is true for a web address, also on this computer", () => {
    assert.equal(redirectLeavesPage("https://claude.ai/api/mcp/auth_callback?code=a"), true);
    assert.equal(redirectLeavesPage("http://127.0.0.1:3333/callback?code=a"), true);
  });

  it("is false for an address that opens an app beside the browser", () => {
    assert.equal(redirectLeavesPage("cursor://anysphere.cursor-mcp/oauth?code=a"), false);
    assert.equal(redirectLeavesPage("com.example.app:/callback?code=a"), false);
  });
});

describe("submitOAuthConsent", () => {
  afterEach(() => mock.restoreAll());

  const submit = (accept: boolean, isMcp: boolean) =>
    submitOAuthConsent({
      accept,
      apiBaseUrl: "https://api.example.test",
      isMcp,
      oauthQuery: "sig=abc",
      permission: "read",
      requestedScope: "openid mcp:read mcp:write",
    });

  const answerWith = (response: Response) =>
    mock.method(globalThis, "fetch", (_url: string, _init: RequestInit) =>
      Promise.resolve(response),
    );

  for (const [accept, isMcp, scope] of [
    [true, true, "openid mcp:read"],
    [false, true, undefined],
    [true, false, undefined],
  ] as const) {
    it(`sends scope ${scope} when accept is ${accept} and isMcp is ${isMcp}`, async () => {
      const fetchMock = answerWith(Response.json({ url: "https://client.example.test/cb" }));

      assert.equal(await submit(accept, isMcp), "https://client.example.test/cb");

      const body = JSON.parse(String(fetchMock.mock.calls[0]?.arguments[1]?.body));
      assert.equal(body.scope, scope);
      assert.equal(body.accept, accept);
    });
  }

  it("does not pass the server message on", async () => {
    answerWith(Response.json({ message: "secret detail" }, { status: 400 }));
    await assert.rejects(submit(true, true), { message: "OAuth consent failed with HTTP 400" });
  });

  it("fails when the response has no redirect URL", async () => {
    answerWith(Response.json({}));
    await assert.rejects(submit(true, true), NO_REDIRECT_MESSAGE);
  });
});
