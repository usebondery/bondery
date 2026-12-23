/**
 * Better Auth must use the named `"uuid"` id strategy.
 *
 * Every auth table has a Postgres uuid key. With a function, the ids that Better Auth derives from a
 * hash are base64url, and each signed token request (ChatGPT, Gemini) returned 500. No database, so
 * this guard runs in CI. `oauth-signed-token-request.test.ts` covers the real request.
 */

import assert from "node:assert/strict";
import { it } from "node:test";
import { loadTestEnv } from "./load-test-env.js";

it("lets Better Auth derive UUID ids for single-use records", async () => {
  loadTestEnv();
  const { auth } = await import("../lib/auth/index.js");
  assert.equal(auth.options.advanced?.database?.generateId, "uuid");
});
