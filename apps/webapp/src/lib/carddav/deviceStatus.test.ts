import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  getClientFamilyKind,
  getDeviceSyncState,
  hasSyncedSince,
  STALE_AFTER_MS,
} from "./deviceStatus.js";

const NOW = Date.parse("2026-11-28T12:00:00.000Z");

function device(lastSyncedAt: string | null) {
  return {
    clientFamily: null,
    createdAt: "2026-11-01T00:00:00.000Z",
    id: "11111111-1111-4111-8111-111111111111",
    keyStart: "abcd",
    lastSeenAt: null,
    lastSyncedAt,
    name: "Phone",
    pausedAt: null,
  };
}

describe("getDeviceSyncState", () => {
  it("waits before the first sync", () => {
    assert.equal(getDeviceSyncState(null, NOW), "waiting");
  });

  it("is synced inside 7 days", () => {
    const recent = new Date(NOW - STALE_AFTER_MS + 60_000).toISOString();
    assert.equal(getDeviceSyncState(recent, NOW), "synced");
  });

  it("is stale after 7 days", () => {
    const old = new Date(NOW - STALE_AFTER_MS - 60_000).toISOString();
    assert.equal(getDeviceSyncState(old, NOW), "stale");
  });
});

describe("getClientFamilyKind", () => {
  it("groups the Apple clients", () => {
    assert.equal(getClientFamilyKind("dataaccessd"), "apple");
    assert.equal(getClientFamilyKind("AddressBookCore"), "apple");
  });

  it("maps the other families", () => {
    assert.equal(getClientFamilyKind("DAVx5"), "android");
    assert.equal(getClientFamilyKind("Thunderbird"), "thunderbird");
    assert.equal(getClientFamilyKind("other"), "other");
    assert.equal(getClientFamilyKind(null), "unknown");
  });
});

describe("hasSyncedSince", () => {
  it("accepts any sync for a new device", () => {
    assert.equal(hasSyncedSince(device("2026-11-28T11:00:00.000Z"), null), true);
    assert.equal(hasSyncedSince(device(null), null), false);
  });

  it("needs a newer sync than the baseline after a rotate", () => {
    const baseline = "2026-11-28T10:00:00.000Z";
    assert.equal(hasSyncedSince(device(baseline), baseline), false);
    assert.equal(hasSyncedSince(device("2026-11-28T10:00:05.000Z"), baseline), true);
  });

  it("is false when the device is missing", () => {
    assert.equal(hasSyncedSince(undefined, null), false);
  });
});
