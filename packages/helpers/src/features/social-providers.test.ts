/**
 * The sign-in credentials Better Auth is built from.
 *
 * The cases that matter are the ones the old pair check handled by hand: a half-set pair, a
 * whitespace value and a shipped placeholder must each leave the provider unregistered.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { FEATURE_REGISTRY } from "#features/registry.js";
import {
  resolveSocialProviderCredentials,
  SOCIAL_PROVIDER_FEATURES,
} from "#features/social-providers.js";

const GITHUB_ID = "BONDERY_PRIVATE_AUTH_GITHUB_CLIENT_ID";
const GITHUB_SECRET = "BONDERY_PRIVATE_AUTH_GITHUB_CLIENT_SECRET";
const LINKEDIN_ID = "BONDERY_PRIVATE_AUTH_LINKEDIN_CLIENT_ID";
const LINKEDIN_SECRET = "BONDERY_PRIVATE_AUTH_LINKEDIN_CLIENT_SECRET";

describe("resolveSocialProviderCredentials", () => {
  it("lists the client id before the secret for each provider", () => {
    assert.deepEqual(FEATURE_REGISTRY[SOCIAL_PROVIDER_FEATURES.github].requires, [
      GITHUB_ID,
      GITHUB_SECRET,
    ]);
    assert.deepEqual(FEATURE_REGISTRY[SOCIAL_PROVIDER_FEATURES.linkedin].requires, [
      LINKEDIN_ID,
      LINKEDIN_SECRET,
    ]);
  });

  it("registers no provider when no key is set", () => {
    assert.deepEqual(resolveSocialProviderCredentials({}), {});
  });

  it("registers a provider that holds both halves and trims them", () => {
    assert.deepEqual(
      resolveSocialProviderCredentials({ [GITHUB_ID]: " gh-id ", [GITHUB_SECRET]: " gh-secret " }),
      { github: { clientId: "gh-id", clientSecret: "gh-secret" } },
    );
  });

  it("leaves out a provider with one half unset, blank or whitespace", () => {
    assert.deepEqual(
      resolveSocialProviderCredentials({
        [GITHUB_ID]: "gh-id",
        [LINKEDIN_ID]: "  ",
        [LINKEDIN_SECRET]: "li-secret",
      }),
      {},
    );
  });

  it("keeps the two providers independent", () => {
    assert.deepEqual(
      resolveSocialProviderCredentials({
        [GITHUB_ID]: "gh-id",
        [GITHUB_SECRET]: "gh-secret",
        [LINKEDIN_ID]: "  ",
        [LINKEDIN_SECRET]: "li-secret",
      }),
      { github: { clientId: "gh-id", clientSecret: "gh-secret" } },
    );
  });

  it("reads an angle-bracket template as unset", () => {
    assert.deepEqual(
      resolveSocialProviderCredentials({
        [GITHUB_ID]: "<your-github-client-id>",
        [GITHUB_SECRET]: "gh-secret",
      }),
      {},
    );
  });
});
