import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isLastUsedMagicLink,
  isLastUsedOAuthProvider,
  isLastUsedPasskey,
  isMagicLinkVerifyErrorCode,
  resolveAnalyticsLoginMethod,
  resolveFilledLoginMethod,
} from "./last-login-method.js";

describe("last login method matching", () => {
  it("matches github and linkedin callback ids from lastLoginMethod", () => {
    assert.equal(isLastUsedOAuthProvider("github", "github"), true);
    assert.equal(isLastUsedOAuthProvider("linkedin", "linkedin"), true);
    assert.equal(isLastUsedOAuthProvider("linkedin_oidc", "linkedin"), true);
    assert.equal(isLastUsedOAuthProvider("github", "linkedin"), false);
  });

  it("matches passkey from verify-authentication", () => {
    assert.equal(isLastUsedPasskey("passkey"), true);
    assert.equal(isLastUsedPasskey("github"), false);
  });

  it("matches magic-link from verify", () => {
    assert.equal(isLastUsedMagicLink("magic-link"), true);
    assert.equal(isLastUsedMagicLink("passkey"), false);
  });

  it("maps analytics login_method without PII", () => {
    assert.equal(resolveAnalyticsLoginMethod("magic-link"), "email");
    assert.equal(resolveAnalyticsLoginMethod("passkey"), "passkey");
    assert.equal(resolveAnalyticsLoginMethod("github"), "oauth_github");
    assert.equal(resolveAnalyticsLoginMethod("linkedin"), "oauth_linkedin");
    assert.equal(resolveAnalyticsLoginMethod(null), undefined);
  });

  it("recognizes magic-link verify error codes", () => {
    assert.equal(isMagicLinkVerifyErrorCode("INVALID_TOKEN"), true);
    assert.equal(isMagicLinkVerifyErrorCode("TOKEN_EXPIRED"), true);
    assert.equal(isMagicLinkVerifyErrorCode("oauth"), false);
    assert.equal(isMagicLinkVerifyErrorCode("internal_server_error"), false);
    assert.equal(isMagicLinkVerifyErrorCode(null), false);
  });
});

describe("filled login method", () => {
  const offered = ["linkedin", "github", "passkey", "email"] as const;

  it("fills only the last used method", () => {
    assert.equal(resolveFilledLoginMethod("linkedin_oidc", offered), "linkedin");
    assert.equal(resolveFilledLoginMethod("github", offered), "github");
    assert.equal(resolveFilledLoginMethod("passkey", offered), "passkey");
    assert.equal(resolveFilledLoginMethod("magic-link", offered), "email");
  });

  it("fills all methods when the last one is unknown", () => {
    assert.equal(resolveFilledLoginMethod(null, offered), null);
    assert.equal(resolveFilledLoginMethod("google", offered), null);
  });

  it("fills all methods when this page does not offer the last one", () => {
    assert.equal(resolveFilledLoginMethod("github", ["linkedin", "email"]), null);
    assert.equal(resolveFilledLoginMethod("passkey", []), null);
  });
});
