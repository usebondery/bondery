import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BETTER_AUTH_LINK_SOCIAL_PATH,
  BETTER_AUTH_SIGN_IN_SOCIAL_PATH,
  isSocialOAuthMutationPath,
  resolveSocialOAuthFeature,
} from "./oauth-social-request.js";

describe("isSocialOAuthMutationPath", () => {
  it("matches Better Auth sign-in and link POSTs", () => {
    assert.equal(isSocialOAuthMutationPath(BETTER_AUTH_SIGN_IN_SOCIAL_PATH), true);
    assert.equal(isSocialOAuthMutationPath(`${BETTER_AUTH_LINK_SOCIAL_PATH}?foo=1`), true);
    assert.equal(isSocialOAuthMutationPath(`${BETTER_AUTH_SIGN_IN_SOCIAL_PATH}/`), true);
    assert.equal(isSocialOAuthMutationPath("/auth/callback/github"), false);
    assert.equal(isSocialOAuthMutationPath("/auth/sign-in/passkey"), false);
  });
});

describe("resolveSocialOAuthFeature", () => {
  it("names the feature a sign-in or link request needs", () => {
    assert.equal(
      resolveSocialOAuthFeature("POST", BETTER_AUTH_SIGN_IN_SOCIAL_PATH, { provider: "github" }),
      "auth-github",
    );
    assert.equal(
      resolveSocialOAuthFeature("POST", BETTER_AUTH_LINK_SOCIAL_PATH, { provider: "linkedin" }),
      "auth-linkedin",
    );
  });

  it("names nothing for GET, other auth paths, other providers or a bad body", () => {
    assert.equal(
      resolveSocialOAuthFeature("GET", BETTER_AUTH_SIGN_IN_SOCIAL_PATH, { provider: "github" }),
      null,
    );
    assert.equal(
      resolveSocialOAuthFeature("POST", "/auth/callback/github", { provider: "github" }),
      null,
    );
    assert.equal(
      resolveSocialOAuthFeature("POST", BETTER_AUTH_SIGN_IN_SOCIAL_PATH, { provider: "google" }),
      null,
    );
    assert.equal(resolveSocialOAuthFeature("POST", BETTER_AUTH_SIGN_IN_SOCIAL_PATH, null), null);
    assert.equal(resolveSocialOAuthFeature("POST", BETTER_AUTH_SIGN_IN_SOCIAL_PATH, []), null);
  });
});
