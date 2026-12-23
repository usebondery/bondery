import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { loadPluginSource } from "./build-llm-plugins.mjs";
import { openAiAuthProblems, pickOpenAiAuth } from "./llm-plugins/openai-auth.mjs";
import { repoRoot } from "./llm-plugins/paths.mjs";
import { validateConfig } from "./llm-plugins/validate-config.mjs";

const MCP_READ_U_RE = /mcp:read/u;
const CLIENTID_U_RE = /clientId/u;
const CLIENTSECRET_U_RE = /clientSecret/u;
const AUTH_EXTRA_U_RE = /auth\.extra/u;
const HOSTS_OPENAI_AUTH_U_RE = /hosts\.openai\.auth/u;
const LIMIT_1024_RE = /1024/u;
const DEMO_RECORDING_URL_U_RE = /demo_recording_url/u;

const { config } = loadPluginSource(repoRoot());
const valid = () => structuredClone(config.hosts.openai.auth);

describe("openAiAuthProblems", () => {
  it("accepts the source config block", () => {
    assert.deepEqual(openAiAuthProblems(valid()), []);
  });

  it("requires authorizationUrl and tokenUrl", () => {
    for (const key of ["authorizationUrl", "tokenUrl"]) {
      const auth = valid();
      Reflect.deleteProperty(auth, key);
      assert.ok(openAiAuthProblems(auth).join("\n").includes(`auth.${key}`), key);
    }
  });

  it("rejects an http URL, a credential, and a fragment", () => {
    for (const bad of [
      "http://api.usebondery.com/auth/oauth2/token",
      "https://user:pass@api.usebondery.com/auth/oauth2/token",
      "https://api.usebondery.com/auth/oauth2/token#frag",
      "not a url",
    ]) {
      const auth = valid();
      auth.tokenUrl = bad;
      assert.notEqual(openAiAuthProblems(auth).length, 0, bad);
    }
  });

  it("rejects an http oidc URL", () => {
    for (const key of ["oidcConfigurationUrl", "oidcUserinfoEndpoint"]) {
      const auth = valid();
      auth[key] = "http://api.usebondery.com/x";
      assert.ok(openAiAuthProblems(auth).join("\n").includes(key), key);
    }
  });

  it("requires non-empty scope lists, with mcp:read in baseScopes", () => {
    for (const key of ["oidcScopesSupported", "baseScopes", "defaultScopes"]) {
      for (const bad of [[], [""], "openid", [1]]) {
        const auth = valid();
        auth[key] = bad;
        assert.notEqual(openAiAuthProblems(auth).length, 0, `${key} ${JSON.stringify(bad)}`);
      }
    }
    const auth = valid();
    auth.baseScopes = ["openid"];
    assert.match(openAiAuthProblems(auth).join("\n"), MCP_READ_U_RE);
  });

  it("rejects a client id, a client secret, and an unknown key", () => {
    const withId = valid();
    withId.client.clientId = "x";
    assert.match(openAiAuthProblems(withId).join("\n"), CLIENTID_U_RE);
    const withSecret = valid();
    withSecret.clientSecret = "x";
    assert.match(openAiAuthProblems(withSecret).join("\n"), CLIENTSECRET_U_RE);
    const unknown = valid();
    unknown.extra = true;
    assert.match(openAiAuthProblems(unknown).join("\n"), AUTH_EXTRA_U_RE);
  });

  it("requires oauth with cimd", () => {
    const auth = valid();
    auth.type = "none";
    auth.client = { mode: "dcr" };
    assert.equal(openAiAuthProblems(auth).length, 2);
  });
});

describe("pickOpenAiAuth", () => {
  it("keeps the known keys and drops the rest", () => {
    const picked = pickOpenAiAuth({ ...valid(), client: { extra: 2, mode: "cimd" }, extra: 1 });
    assert.equal("extra" in picked, false);
    assert.deepEqual(picked.client, { mode: "cimd" });
  });
});

describe("validateConfig", () => {
  it("rejects an invalid auth block, a long description, and an http demo URL", () => {
    const badAuth = structuredClone(config);
    delete badAuth.hosts.openai.auth.tokenUrl;
    assert.throws(() => validateConfig(badAuth), HOSTS_OPENAI_AUTH_U_RE);

    const longDescription = structuredClone(config);
    longDescription.description = "x".repeat(1025);
    assert.throws(() => validateConfig(longDescription), LIMIT_1024_RE);

    const badDemo = structuredClone(config);
    badDemo.hosts.openai.review.demo_recording_url = "http://example.test/demo";
    assert.throws(() => validateConfig(badDemo), DEMO_RECORDING_URL_U_RE);
  });

  it("accepts an https demo URL and an empty one", () => {
    for (const url of ["https://example.test/demo", ""]) {
      const next = structuredClone(config);
      next.hosts.openai.review.demo_recording_url = url;
      assert.doesNotThrow(() => validateConfig(next));
    }
  });
});
