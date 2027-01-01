import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createSessionEndGuard } from "./sessionEndGuard";

describe("createSessionEndGuard", () => {
  it("lets the first end win", () => {
    const guard = createSessionEndGuard();
    assert.equal(guard.claim("session_expired"), true);
    assert.equal(guard.claim("user_initiated"), false);
  });

  it("keeps a 401 during the deletion from ending the session as expired", () => {
    const guard = createSessionEndGuard();
    guard.startAccountDeletion();
    assert.equal(guard.claim("session_expired"), false);
    assert.equal(guard.claim("account_deleted"), true);
  });

  it("keeps a late 401 from replacing the goodbye page", () => {
    const guard = createSessionEndGuard();
    guard.startAccountDeletion();
    assert.equal(guard.claim("account_deleted"), true);
    assert.equal(guard.claim("session_expired"), false);
  });

  it("reports an expired session after a failed deletion", () => {
    const guard = createSessionEndGuard();
    guard.startAccountDeletion();
    guard.claim("session_expired");
    assert.equal(guard.abandonAccountDeletion(), true);
    assert.equal(guard.claim("session_expired"), true);
  });

  it("returns to normal after a failed deletion with a valid session", () => {
    const guard = createSessionEndGuard();
    guard.startAccountDeletion();
    assert.equal(guard.abandonAccountDeletion(), false);
    assert.equal(guard.claim("session_expired"), true);
  });
});
