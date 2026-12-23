import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, it } from "node:test";
import { mcp } from "@better-auth/mcp";
import {
  BETTER_AUTH_BASE_PATH,
  betterAuthOpenIdConfigurationPath,
} from "@bondery/helpers/globals/paths";
import {
  MCP_OAUTH_SCOPES,
  MCP_READ_SCOPE,
  MCP_WRITE_SCOPE,
  OIDC_SCOPES,
  resolveMcpResourceIdentifier,
  resolveOAuthIssuerIdentifier,
} from "../lib/auth/auth-public.js";

/**
 * The OpenAI plugin lists its OAuth URLs and scopes as literals in
 * `llm-plugins/src/plugin.config.json`. A literal can drift from what the API serves. This test
 * derives each value from the API code and compares it with the literal.
 *
 * No database: the endpoint paths come from the Better Auth `mcp()` plugin object, the scopes and
 * resource identifiers from `auth-public.ts`, and the base path from `@bondery/helpers`. The
 * production API origin comes from the plugin's own MCP URL.
 */

interface OpenAiAuth {
  authorizationServerBase: string;
  authorizationUrl: string;
  baseScopes: string[];
  defaultScopes: string[];
  oidcConfigurationUrl: string;
  oidcScopesSupported: string[];
  oidcUserinfoEndpoint: string;
  resource: string;
  tokenUrl: string;
}

interface PluginConfig {
  hosts: { openai: { auth: OpenAiAuth } };
  mcp: { url: string };
}

const config = JSON.parse(
  readFileSync(new URL("../../../../llm-plugins/src/plugin.config.json", import.meta.url), "utf8"),
) as PluginConfig;
const { auth } = config.hosts.openai;
const apiOrigin = new URL(config.mcp.url).origin;

/** Endpoint paths the Better Auth MCP plugin mounts under the auth base path. */
function endpointPath(name: string): string {
  const plugin = mcp({
    consentPage: `${apiOrigin}/oauth/consent`,
    loginPage: `${apiOrigin}/oauth/login`,
    resource: config.mcp.url,
    scopes: [...MCP_OAUTH_SCOPES],
  });
  const endpoints = plugin.endpoints as unknown as Record<string, { path?: string }>;
  const path = endpoints[name]?.path;
  assert.ok(path, `Better Auth mcp() has no ${name} endpoint`);
  return path;
}

describe("the OpenAI plugin OAuth block matches the API", () => {
  let previousApiUrl: string | undefined;

  beforeEach(() => {
    previousApiUrl = process.env["BONDERY_PUBLIC_API_URL"];
    process.env["BONDERY_PUBLIC_API_URL"] = apiOrigin;
  });

  afterEach(() => {
    if (previousApiUrl === undefined) {
      delete process.env["BONDERY_PUBLIC_API_URL"];
    } else {
      process.env["BONDERY_PUBLIC_API_URL"] = previousApiUrl;
    }
  });

  it("requests only scopes the API advertises, and always mcp:read", () => {
    const advertised = new Set<string>(MCP_OAUTH_SCOPES);
    for (const scope of [...auth.baseScopes, ...auth.defaultScopes]) {
      assert.ok(advertised.has(scope), `${scope} is not an MCP OAuth scope of the API`);
    }
    assert.ok(auth.baseScopes.includes(MCP_READ_SCOPE));
    assert.ok(auth.defaultScopes.includes(MCP_READ_SCOPE));
    assert.ok(auth.defaultScopes.includes(MCP_WRITE_SCOPE));
  });

  it("lists the OIDC scopes the API supports", () => {
    assert.deepEqual(auth.oidcScopesSupported, [...OIDC_SCOPES]);
  });

  it("names the MCP resource the API computes for the production origin", () => {
    assert.equal(auth.resource, resolveMcpResourceIdentifier());
    assert.equal(auth.resource, config.mcp.url);
  });

  it("names the authorization server base the API uses as its issuer", () => {
    assert.equal(auth.authorizationServerBase, resolveOAuthIssuerIdentifier());
    assert.equal(auth.authorizationServerBase, `${apiOrigin}${BETTER_AUTH_BASE_PATH}`);
  });

  it("uses the endpoint paths Better Auth mounts under the auth base path", () => {
    const base = `${apiOrigin}${BETTER_AUTH_BASE_PATH}`;
    assert.equal(auth.authorizationUrl, `${base}${endpointPath("oauth2Authorize")}`);
    assert.equal(auth.tokenUrl, `${base}${endpointPath("oauth2Token")}`);
    assert.equal(auth.oidcUserinfoEndpoint, `${base}${endpointPath("oauth2UserInfo")}`);
    assert.equal(auth.oidcConfigurationUrl, `${base}${endpointPath("getOpenIdConfig")}`);
    assert.equal(auth.oidcConfigurationUrl, `${apiOrigin}${betterAuthOpenIdConfigurationPath()}`);
  });
});
