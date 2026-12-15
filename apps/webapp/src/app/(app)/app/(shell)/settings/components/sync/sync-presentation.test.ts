import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { BridgeDeviceListItem } from "@bondery/schemas/bridge";
import {
  detectDesktopOs,
  isHostedBonderyOrigin,
  syncBadge,
  syncSummary,
  UNSEEN_MS,
} from "./sync-presentation.js";

const NOW = new Date("2026-12-15T12:00:00.000Z");

function device(patch: Partial<BridgeDeviceListItem> = {}): BridgeDeviceListItem {
  return {
    appVersion: "0.1.0",
    connectors: [
      {
        accountLabel: "Casey Quinn",
        connector: "linkedin",
        nextRunAt: "2026-12-16T02:00:00.000Z",
        status: "ok",
      },
    ],
    id: "11111111-1111-4111-8111-111111111111",
    installId: "22222222-2222-4222-8222-222222222222",
    lastRun: {
      errorCode: null,
      finishedAt: "2026-12-15T02:14:00.000Z",
      id: "33333333-3333-4333-8333-333333333333",
      startedAt: "2026-12-15T02:14:00.000Z",
      status: "ok",
      trigger: "schedule",
    },
    lastSeenAt: "2026-12-15T11:55:00.000Z",
    name: "Oak Desk",
    platform: "macos",
    signedOutAt: null,
    ...patch,
  };
}

describe("syncBadge", () => {
  const base = {
    appVersion: "0.1.0",
    lastSeenAt: NOW.toISOString(),
    minBridgeVersion: "0.1.0",
    now: NOW,
    signedOutAt: null,
  };

  it("lets signed out win over an old app version", () => {
    assert.equal(
      syncBadge({ ...base, appVersion: "0.0.1", signedOutAt: NOW.toISOString(), status: "ok" }),
      "signed_out",
    );
  });

  it("lets an old app version win over a LinkedIn sign-in", () => {
    assert.equal(
      syncBadge({ ...base, appVersion: "0.0.1", status: "auth_required" }),
      "update_needed",
    );
  });

  it("lets LinkedIn sign-in win over a computer that has not been seen", () => {
    assert.equal(
      syncBadge({
        ...base,
        lastSeenAt: new Date(NOW.getTime() - UNSEEN_MS - 1000).toISOString(),
        status: "auth_required",
      }),
      "needs_sign_in",
    );
  });

  it("labels a quiet computer that has not been seen for 7 days", () => {
    assert.equal(
      syncBadge({
        ...base,
        lastSeenAt: new Date(NOW.getTime() - UNSEEN_MS - 1000).toISOString(),
        status: "ok",
      }),
      "not_seen",
    );
  });

  it("labels a current computer that last synced as working", () => {
    assert.equal(syncBadge({ ...base, status: "ok" }), "working");
    assert.equal(syncBadge({ ...base, status: "watching" }), "working");
  });

  it("labels an older app than the manifest minimum as update needed", () => {
    assert.equal(syncBadge({ ...base, appVersion: "0.0.1", status: "ok" }), "update_needed");
  });
});

describe("syncSummary", () => {
  it("says watching until a finished import exists", () => {
    const summary = syncSummary(
      [
        device({
          connectors: [
            {
              accountLabel: "Casey Quinn",
              connector: "linkedin",
              nextRunAt: null,
              status: "watching",
            },
          ],
          lastRun: null,
        }),
      ],
      NOW,
    );
    assert.deepEqual(summary, { kind: "watching", warning: false });
  });

  it("names the computer of the newest finished run", () => {
    const summary = syncSummary([device()], NOW);
    if (summary?.kind !== "synced") {
      throw new Error("expected a synced summary");
    }
    assert.equal(summary.computer, "Oak Desk");
    assert.equal(summary.warning, false);
  });
});

describe("detectDesktopOs", () => {
  it("detects Mac and Windows and ignores a phone user agent", () => {
    assert.equal(detectDesktopOs("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)"), "macos");
    assert.equal(detectDesktopOs("Mozilla/5.0 (Windows NT 10.0; Win64; x64)"), "windows");
    assert.equal(
      detectDesktopOs("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)"),
      "other",
    );
  });
});

describe("isHostedBonderyOrigin", () => {
  it("treats usebondery.com as hosted and any other origin as a typed server", () => {
    assert.equal(isHostedBonderyOrigin("https://app.usebondery.com"), true);
    assert.equal(isHostedBonderyOrigin("https://app.beta.usebondery.com"), true);
    assert.equal(isHostedBonderyOrigin("https://app.usebondery.test"), false);
    assert.equal(isHostedBonderyOrigin("https://bondery.example.com"), false);
  });
});
