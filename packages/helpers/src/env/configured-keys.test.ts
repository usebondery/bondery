import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hasRealEnvValue, isPlaceholderEnvValue } from "#env/configured-keys.js";

describe("isPlaceholderEnvValue", () => {
  it("treats an undefined, empty or blank value as a placeholder", () => {
    assert.equal(isPlaceholderEnvValue(undefined, "sk_test_<key>"), true);
    assert.equal(isPlaceholderEnvValue("", "sk_test_<key>"), true);
    assert.equal(isPlaceholderEnvValue("   ", "sk_test_<key>"), true);
  });

  it("treats an angle-bracket template as a placeholder", () => {
    assert.equal(isPlaceholderEnvValue("sk_live_<your-stripe-secret-key>", "anything"), true);
    assert.equal(isPlaceholderEnvValue("price_<monthly>", "anything"), true);
  });

  it("treats the example value itself as a placeholder", () => {
    assert.equal(isPlaceholderEnvValue("ops@example.com", "ops@example.com"), true);
  });

  it("accepts a real value", () => {
    assert.equal(isPlaceholderEnvValue("sk_live_1RealSecret", "sk_test_<key>"), false);
  });
});

describe("hasRealEnvValue", () => {
  it("reads the manifest example for the key", () => {
    assert.equal(
      hasRealEnvValue("BONDERY_PRIVATE_STRIPE_SECRET_KEY", "sk_test_<your-stripe-secret-key>"),
      false,
    );
    assert.equal(hasRealEnvValue("BONDERY_PRIVATE_STRIPE_SECRET_KEY", "sk_live_1RealSecret"), true);
  });

  it("has no example to compare for an unknown key", () => {
    assert.equal(hasRealEnvValue("BONDERY_NOT_IN_THE_MANIFEST", "some-value"), true);
  });
});
