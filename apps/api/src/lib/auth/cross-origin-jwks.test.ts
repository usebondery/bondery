import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isCrossOriginJwksUriAllowed } from "./cross-origin-jwks.js";

const GEMINI_CLIENT =
  "https://accountlinking.google.com/clientidmetadata/user_bound_provider/user_bound_custom-mcp-1";
const GEMINI_KEYS =
  "https://www.gstatic.com/account-linking/.well-known/client-assertion-signature-verification-key.json";

describe("isCrossOriginJwksUriAllowed", () => {
  it("accepts Gemini with its published key origin", () => {
    assert.equal(
      isCrossOriginJwksUriAllowed({ clientId: GEMINI_CLIENT, jwksUri: GEMINI_KEYS }),
      true,
    );
  });

  const refused = {
    "a lookalike client host": [
      "https://accountlinking.google.com.evil.example/client",
      GEMINI_KEYS,
    ],
    "a malformed client id": ["not-a-url", GEMINI_KEYS],
    "a malformed key URL": [GEMINI_CLIENT, "not-a-url"],
    "another client that uses the Gemini key origin": [
      "https://evil.example/client.json",
      GEMINI_KEYS,
    ],
    "Gemini over plain HTTP keys": [GEMINI_CLIENT, "http://www.gstatic.com/keys.json"],
    "Gemini with another key origin": [GEMINI_CLIENT, "https://evil.example/keys.json"],
    "two unlisted origins": ["https://a.example/client.json", "https://b.example/keys.json"],
  } as const;

  for (const [name, [clientId, jwksUri]] of Object.entries(refused)) {
    it(`refuses ${name}`, () => {
      assert.equal(isCrossOriginJwksUriAllowed({ clientId, jwksUri }), false);
    });
  }
});
