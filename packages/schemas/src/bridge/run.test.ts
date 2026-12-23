import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BRIDGE_DEVICE_NAME_MAX_LENGTH,
  BRIDGE_ERROR_CODE_MAX_LENGTH,
  bridgeRunFinishRequestSchema,
  bridgeRunLeaseRequestSchema,
  bridgeRunLeaseResponseSchema,
  bridgeRunListItemSchema,
  bridgeRunTooSoonBodySchema,
} from "#bridge/run.js";

const AT = "2026-12-14T12:00:00.000Z";
const RUN_ID = "33333333-3333-4333-8333-333333333333";
const DEVICE_ID = "11111111-1111-4111-8111-111111111111";

describe("bridge run schemas", () => {
  it("accepts a lease request and a running lease", () => {
    const request = { connector: "linkedin" as const, trigger: "manual" as const };
    assert.deepEqual(bridgeRunLeaseRequestSchema.parse(request), request);
    const response = {
      run: {
        connector: "linkedin" as const,
        deviceId: DEVICE_ID,
        id: RUN_ID,
        startedAt: AT,
        status: "running" as const,
        trigger: "manual" as const,
      },
    };
    assert.deepEqual(bridgeRunLeaseResponseSchema.parse(response), response);
  });

  it("accepts a finish body with status and errorCode only", () => {
    const input = { errorCode: "throttled", status: "throttled" as const };
    assert.deepEqual(bridgeRunFinishRequestSchema.parse(input), input);
    assert.equal(
      bridgeRunFinishRequestSchema.safeParse({ errorCode: null, status: "ok" }).success,
      true,
    );
  });

  it("rejects counts, a running finish, and an over-long error code", () => {
    assert.equal(
      bridgeRunFinishRequestSchema.safeParse({
        discovered: 3,
        errorCode: null,
        status: "ok",
      }).success,
      false,
    );
    assert.equal(
      bridgeRunFinishRequestSchema.safeParse({ errorCode: null, status: "running" }).success,
      false,
    );
    assert.equal(
      bridgeRunFinishRequestSchema.safeParse({
        errorCode: "x".repeat(BRIDGE_ERROR_CODE_MAX_LENGTH + 1),
        status: "failed",
      }).success,
      false,
    );
  });

  it("accepts the too-soon body and rejects an over-long device name", () => {
    const body = {
      error: {
        code: "bridge_run_too_soon" as const,
        details: {
          lastRunDeviceName: "Studio Mac",
          lastRunStartedAt: AT,
          nextAllowedAt: AT,
        },
      },
    };
    assert.deepEqual(bridgeRunTooSoonBodySchema.parse(body), body);
    const details = {
      ...body.error.details,
      lastRunDeviceName: "n".repeat(BRIDGE_DEVICE_NAME_MAX_LENGTH + 1),
    };
    assert.equal(
      bridgeRunTooSoonBodySchema.safeParse({ error: { ...body.error, details } }).success,
      false,
    );
  });

  it("accepts a run list item and rejects a negative count", () => {
    const item = {
      connector: "linkedin" as const,
      deviceId: DEVICE_ID,
      discovered: 2,
      enriched: 1,
      errorCode: null,
      failed: 0,
      finishedAt: AT,
      id: RUN_ID,
      imported: 2,
      startedAt: AT,
      status: "ok" as const,
      trigger: "schedule" as const,
    };
    assert.deepEqual(bridgeRunListItemSchema.parse(item), item);
    assert.equal(bridgeRunListItemSchema.safeParse({ ...item, imported: -1 }).success, false);
  });
});
