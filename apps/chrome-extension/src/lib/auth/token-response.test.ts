import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { storedTokensSchema, tokenResponseSchema, toStoredTokens } from "./token-response";

describe("tokenResponseSchema", () => {
  it("refuses a response without an access token", () => {
    for (const body of [{ error: "invalid_grant" }, { access_token: "" }, null]) {
      assert.equal(tokenResponseSchema.safeParse(body).success, false);
    }
  });
});

describe("toStoredTokens", () => {
  it("keeps the current refresh token when a refresh sends none", () => {
    assert.equal(toStoredTokens({ access_token: "a" }, "current")?.refreshToken, "current");
    assert.equal(
      toStoredTokens({ access_token: "a", refresh_token: "next" }, "current")?.refreshToken,
      "next",
    );
  });

  it("gives null when there is no refresh token at all", () => {
    assert.equal(toStoredTokens({ access_token: "a" }), null);
  });
});

describe("storedTokensSchema", () => {
  it("refuses the entry that an older version stored for a bad response", () => {
    const stored = { expiresAt: 1_900_000_000, refreshToken: "r" };
    assert.equal(storedTokensSchema.safeParse(stored).success, false);
    assert.equal(storedTokensSchema.safeParse({ ...stored, accessToken: "a" }).success, true);
  });
});
