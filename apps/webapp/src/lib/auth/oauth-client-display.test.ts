import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "node:test";
import {
  resolveFirstPartyOAuthClientName,
  resolveOAuthClientDisplay,
  truncateOAuthClientName,
} from "./oauth-client-display.js";

const firstPartyIds = { chromeExtensionClientId: "ext-id", webappClientId: "webapp-id" };
const names = {
  chromeExtensionName: "Bondery Chrome Extension",
  unknownName: "Unknown application",
  webappName: "Bondery",
};

const lookup = (clientId: string) =>
  resolveOAuthClientDisplay({
    apiBaseUrl: "https://api.example.test",
    clientId,
    firstPartyIds,
    names,
    oauthQuery: "sig=abc",
  });

describe("truncateOAuthClientName", () => {
  it("keeps a short name", () => {
    assert.equal(truncateOAuthClientName("Claude"), "Claude");
  });

  it("cuts a very long name", () => {
    assert.equal(truncateOAuthClientName("a".repeat(200)), `${"a".repeat(60)}…`);
  });

  it("does not split an emoji at the cut", () => {
    assert.equal(truncateOAuthClientName("😀".repeat(61)), `${"😀".repeat(60)}…`);
  });
});

describe("resolveFirstPartyOAuthClientName", () => {
  it("names first-party clients and no others", () => {
    assert.equal(
      resolveFirstPartyOAuthClientName("ext-id", firstPartyIds, names),
      "Bondery Chrome Extension",
    );
    assert.equal(resolveFirstPartyOAuthClientName("opaque-id", firstPartyIds, names), null);
  });
});

describe("resolveOAuthClientDisplay", () => {
  afterEach(() => mock.restoreAll());

  it("does not send a request for a first-party client", async () => {
    const fetchMock = mock.method(globalThis, "fetch", () => Promise.reject(new Error("unused")));
    assert.deepEqual(await lookup("webapp-id"), { name: "Bondery" });
    assert.equal(fetchMock.mock.callCount(), 0);
  });

  it("truncates the registered name of a third-party client", async () => {
    mock.method(globalThis, "fetch", () =>
      Promise.resolve(Response.json({ client_name: "x".repeat(100) })),
    );
    assert.deepEqual(await lookup("opaque-id"), { name: `${"x".repeat(60)}…` });
  });

  it("falls back to the hostname when both requests fail", async () => {
    mock.method(globalThis, "fetch", () => Promise.reject(new Error("offline")));
    assert.deepEqual(await lookup("https://claude.ai/oauth/client"), {
      hostname: "claude.ai",
      name: "claude.ai",
    });
  });
});
