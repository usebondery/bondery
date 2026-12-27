import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bridgeConnectorStatusSchema } from "#bridge/connector-status.js";

const STATUSES = [
  "auth_required",
  "check_in",
  "linkedin_not_connected",
  "offline",
  "ok",
  "paused",
  "restricted",
  "server_unreachable",
  "signed_out",
  "stale",
  "synced_elsewhere",
  "syncing",
  "throttled",
  "unsupported_server",
  "update_required",
  "watching",
] as const;

describe("bridgeConnectorStatusSchema", () => {
  it("accepts every user-facing state", () => {
    for (const status of STATUSES) {
      assert.equal(bridgeConnectorStatusSchema.parse(status), status);
    }
  });

  it("rejects a hyphenated label and an unknown state", () => {
    assert.equal(bridgeConnectorStatusSchema.safeParse("signed-out").success, false);
    assert.equal(bridgeConnectorStatusSchema.safeParse("challenge").success, false);
    assert.equal(bridgeConnectorStatusSchema.safeParse("").success, false);
  });
});
