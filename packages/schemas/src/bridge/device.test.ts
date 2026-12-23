import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BRIDGE_ACCOUNT_LABEL_MAX_LENGTH,
  BRIDGE_APP_VERSION_MAX_LENGTH,
  bridgeDeviceListItemSchema,
  bridgeHeartbeatRequestSchema,
  bridgeHeartbeatResponseSchema,
  bridgeRegisterDeviceRequestSchema,
} from "#bridge/device.js";
import { BRIDGE_DEVICE_NAME_MAX_LENGTH } from "#bridge/run.js";

const AT = "2026-12-14T12:00:00.000Z";
const DEVICE_ID = "11111111-1111-4111-8111-111111111111";
const INSTALL_ID = "22222222-2222-4222-8222-222222222222";
const RUN_ID = "33333333-3333-4333-8333-333333333333";

function device() {
  return {
    appVersion: "0.1.0",
    id: DEVICE_ID,
    installId: INSTALL_ID,
    lastSeenAt: AT,
    name: "Studio Mac",
    platform: "macos" as const,
    signedOutAt: null,
  };
}

describe("bridge device schemas", () => {
  it("accepts a register request", () => {
    const input = {
      appVersion: "0.1.0",
      installId: INSTALL_ID,
      name: "Studio Mac",
      platform: "macos" as const,
    };
    assert.deepEqual(bridgeRegisterDeviceRequestSchema.parse(input), input);
  });

  it("rejects a name or version past its maximum", () => {
    const input = {
      appVersion: "0.1.0",
      installId: INSTALL_ID,
      name: "n".repeat(BRIDGE_DEVICE_NAME_MAX_LENGTH + 1),
      platform: "macos" as const,
    };
    assert.equal(bridgeRegisterDeviceRequestSchema.safeParse(input).success, false);
    assert.equal(
      bridgeRegisterDeviceRequestSchema.safeParse({
        ...input,
        appVersion: "1".repeat(BRIDGE_APP_VERSION_MAX_LENGTH + 1),
        name: "Studio Mac",
      }).success,
      false,
    );
  });

  it("accepts a heartbeat and its schedule", () => {
    const request = {
      appVersion: "0.1.0",
      connectors: [
        {
          accountLabel: "Ada Lovelace",
          accountRef: "ada-lovelace",
          connector: "linkedin" as const,
          status: "watching" as const,
        },
      ],
    };
    assert.deepEqual(bridgeHeartbeatRequestSchema.parse(request), request);
    const response = {
      connectors: {
        linkedin: {
          lastRunDeviceName: "Studio Mac",
          lastRunStartedAt: AT,
          nextAllowedAt: AT,
        },
      },
      device: device(),
    };
    assert.deepEqual(bridgeHeartbeatResponseSchema.parse(response), response);
  });

  it("rejects an account label past its maximum", () => {
    const request = {
      appVersion: "0.1.0",
      connectors: [
        {
          accountLabel: "a".repeat(BRIDGE_ACCOUNT_LABEL_MAX_LENGTH + 1),
          accountRef: null,
          connector: "linkedin" as const,
          status: "ok" as const,
        },
      ],
    };
    assert.equal(bridgeHeartbeatRequestSchema.safeParse(request).success, false);
  });

  it("rejects a management list item that includes accountRef", () => {
    const item = {
      ...device(),
      connectors: [
        {
          accountLabel: "Ada Lovelace",
          accountRef: "ada-lovelace",
          connector: "linkedin",
          nextRunAt: AT,
          status: "ok",
        },
      ],
      lastRun: {
        errorCode: null,
        finishedAt: AT,
        id: RUN_ID,
        startedAt: AT,
        status: "ok",
        trigger: "schedule",
      },
    };
    assert.equal(bridgeDeviceListItemSchema.safeParse(item).success, false);
    const [connector] = item.connectors;
    assert.ok(connector);
    const { accountRef, ...publicConnector } = connector;
    assert.equal(accountRef, "ada-lovelace");
    assert.equal(
      bridgeDeviceListItemSchema.safeParse({ ...item, connectors: [publicConnector] }).success,
      true,
    );
  });
});
