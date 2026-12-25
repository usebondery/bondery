import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MIN_BRIDGE_VERSION } from "@bondery/helpers";
import { BRIDGE_OAUTH_CLIENT_ID } from "@bondery/helpers/env/oauth-client-ids";
import { bridgeManifestSchema } from "@bondery/schemas/bridge";
import { loadTestEnv } from "./load-test-env.js";

describe("bridge manifest", () => {
  it("returns the Bridge manifest without auth", async () => {
    loadTestEnv();
    // An operator can write the origin with a trailing slash. The Bridge compares origins.
    process.env["BONDERY_PUBLIC_WEBAPP_URL"] = "https://app.example.test/";

    const { createTestApp } = await import("./create-test-app.js");
    const app = await createTestApp();
    const response = await app.inject({ method: "GET", url: "/bridge/manifest" });
    assert.equal(response.statusCode, 200, response.body);
    const body: unknown = response.json();
    const manifest = bridgeManifestSchema.parse(body);
    assert.equal(manifest.minBridgeVersion, MIN_BRIDGE_VERSION);
    assert.equal(manifest.oauth.clientId, BRIDGE_OAUTH_CLIENT_ID);
    assert.equal(manifest.capabilities.linkedinConnectionSync, true);
    assert.deepEqual(manifest.downloads, []);
    assert.equal(manifest.oauth.authorizationEndpoint.endsWith("/oauth2/authorize"), true);
    assert.equal(manifest.oauth.tokenEndpoint.endsWith("/oauth2/token"), true);
    assert.equal(manifest.oauth.revocationEndpoint.endsWith("/oauth2/revoke"), true);
    assert.equal(manifest.webappUrl, "https://app.example.test");
    await app.close();
  });
});
