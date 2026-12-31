/**
 * Discovery advertises only scopes that a third-party client can get, and names the MCP server.
 *
 * MCP clients such as ChatGPT ask for the scopes that discovery lists. A listed scope that the
 * server refuses ends the sign-in with `invalid_scope` before the user sees a login page.
 *
 * No database: the app serves these documents from the auth configuration.
 */

import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import {
  betterAuthAuthorizationServerMetadataPaths,
  betterAuthOpenIdConfigurationPaths,
  betterAuthProtectedResourceMetadataPaths,
} from "@bondery/helpers/globals/paths";
import type { FastifyInstance } from "fastify";
import { API_ACCESS_SCOPE, MCP_OAUTH_SCOPES } from "../lib/auth/auth-public.js";
import { loadTestEnv } from "./load-test-env.js";

describe("scopes advertised by OAuth discovery", () => {
  let app: FastifyInstance;

  before(async () => {
    loadTestEnv();
    const { createTestApp } = await import("./create-test-app.js");
    app = await createTestApp();
  });

  after(async () => {
    await app.close();
  });

  async function advertisedScopes(url: string): Promise<string[]> {
    const response = await app.inject({ method: "GET", url });
    assert.equal(response.statusCode, 200, `${url}: ${response.body}`);
    const { scopes_supported: scopes } = response.json() as { scopes_supported?: string[] };
    assert.ok(scopes, `${url} must list scopes_supported`);
    return scopes;
  }

  it("lists only scopes an MCP client can get on the authorization server", async () => {
    for (const path of [
      ...betterAuthAuthorizationServerMetadataPaths(),
      ...betterAuthOpenIdConfigurationPaths(),
    ]) {
      const scopes = await advertisedScopes(path);
      assert.deepEqual(scopes, [...MCP_OAUTH_SCOPES], path);
      assert.equal(scopes.includes(API_ACCESS_SCOPE), false, path);
    }
  });

  it("names the MCP server in the protected-resource metadata", async () => {
    for (const path of betterAuthProtectedResourceMetadataPaths()) {
      const response = await app.inject({ method: "GET", url: path });
      assert.equal(response.statusCode, 200, `${path}: ${response.body}`);
      const metadata = response.json() as { resource?: string; resource_name?: string };
      assert.equal(metadata.resource_name, "Bondery MCP", path);
      assert.ok(metadata.resource?.endsWith("/mcp"), `${path} must keep the plugin's document`);
    }
  });
});
