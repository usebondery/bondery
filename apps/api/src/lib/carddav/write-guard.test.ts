/**
 * Mass-change guard against real Postgres. Needs a migrated database. It runs in `test:api`.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { describe, it } from "node:test";
import { prisma } from "@bondery/db";
import { CARDDAV_LIMITS } from "@bondery/schemas";
import { newUser, registerReconcileTestHooks } from "./reconcile-test-helpers.js";
import {
  assertDeviceMayWrite,
  DevicePausedError,
  pruneDeviceWrites,
  recordDeviceWrite,
} from "./write-guard.js";

registerReconcileTestHooks();

const ROLLBACK_PATTERN = /rollback/u;
const CHECK_VIOLATION_PATTERN = /check|constraint/iu;

const HOUR_MS = 3_600_000;
/** Age of a device past its setup window, so the steady limits apply. */
const ESTABLISHED_AGE_HOURS = CARDDAV_LIMITS.guardSetupWindowHours * 2;

/** Creates a device connected `ageHours` ago. The default is past the setup window. */
async function newDevice(ageHours: number = ESTABLISHED_AGE_HOURS) {
  const user = await newUser();
  const key = await prisma.apikey.create({
    data: { configId: "carddav", key: randomUUID(), name: "Guard", referenceId: user.id },
  });
  const device = await prisma.carddavDevice.create({
    data: {
      apiKeyId: key.id,
      createdAt: new Date(Date.now() - ageHours * HOUR_MS),
      name: "Guard",
      userId: user.id,
    },
  });
  return { ctx: user.ctx, deviceId: device.id };
}

/** Inserts `count` guard rows at once, `ageMinutes` old, without the pause check. */
async function seedWrites(
  deviceId: string,
  kind: "create" | "delete" | "edit",
  count: number,
  ageMinutes = 0,
): Promise<void> {
  await prisma.carddavDeviceWrite.createMany({
    data: Array.from({ length: count }, () => ({
      createdAt: new Date(Date.now() - ageMinutes * 60_000),
      deviceId,
      kind,
    })),
  });
}

async function isPaused(deviceId: string): Promise<boolean> {
  const device = await prisma.carddavDevice.findUniqueOrThrow({ where: { id: deviceId } });
  return device.pausedAt !== null;
}

describe("mass-change guard", () => {
  it("pauses on the 21st delete and not before", async () => {
    const { deviceId } = await newDevice();
    await seedWrites(deviceId, "delete", CARDDAV_LIMITS.guardMaxDeletes - 1);

    await recordDeviceWrite(prisma, deviceId, "delete");
    assert.equal(await isPaused(deviceId), false, "the 20th delete is allowed");

    await recordDeviceWrite(prisma, deviceId, "delete");
    assert.equal(await isPaused(deviceId), true, "the 21st delete pauses");
  });

  it("pauses on the 201st create or edit and not before", async () => {
    const { deviceId } = await newDevice();
    await seedWrites(deviceId, "create", 100);
    await seedWrites(deviceId, "edit", CARDDAV_LIMITS.guardMaxWrites - 101);

    await recordDeviceWrite(prisma, deviceId, "edit");
    assert.equal(await isPaused(deviceId), false, "the 200th write is allowed");

    await recordDeviceWrite(prisma, deviceId, "create");
    assert.equal(await isPaused(deviceId), true, "the 201st write pauses");
  });

  it("lets a device in its setup window write up to the setup limit", async () => {
    const { deviceId } = await newDevice(0);
    await seedWrites(deviceId, "create", CARDDAV_LIMITS.guardSetupMaxWrites - 1);

    await recordDeviceWrite(prisma, deviceId, "create");
    assert.equal(await isPaused(deviceId), false, "the first-sync upload is allowed");

    await recordDeviceWrite(prisma, deviceId, "create");
    assert.equal(await isPaused(deviceId), true, "one past the setup limit pauses");
  });

  it("keeps the delete limit for a device in its setup window", async () => {
    const { deviceId } = await newDevice(0);
    await seedWrites(deviceId, "delete", CARDDAV_LIMITS.guardMaxDeletes);

    await recordDeviceWrite(prisma, deviceId, "delete");
    assert.equal(await isPaused(deviceId), true);
  });

  it("applies the steady write limit once the setup window ends", async () => {
    const { deviceId } = await newDevice(CARDDAV_LIMITS.guardSetupWindowHours + 1);
    await seedWrites(deviceId, "create", CARDDAV_LIMITS.guardMaxWrites);

    await recordDeviceWrite(prisma, deviceId, "create");
    assert.equal(await isPaused(deviceId), true);
  });

  it("does not count rows outside the window", async () => {
    const { deviceId } = await newDevice();
    await seedWrites(deviceId, "delete", 50, CARDDAV_LIMITS.guardWindowMinutes + 5);
    await seedWrites(deviceId, "edit", 500, CARDDAV_LIMITS.guardWindowMinutes + 5);

    await recordDeviceWrite(prisma, deviceId, "delete");
    await recordDeviceWrite(prisma, deviceId, "edit");

    assert.equal(await isPaused(deviceId), false);
  });

  it("does not let deletes and writes add up across the two limits", async () => {
    const { deviceId } = await newDevice();
    await seedWrites(deviceId, "delete", CARDDAV_LIMITS.guardMaxDeletes);
    await seedWrites(deviceId, "edit", CARDDAV_LIMITS.guardMaxWrites - 1);

    await recordDeviceWrite(prisma, deviceId, "edit");

    assert.equal(await isPaused(deviceId), false);
  });

  it("refuses a paused device with a retry hint", async () => {
    const { deviceId } = await newDevice();
    await assertDeviceMayWrite(prisma, deviceId);
    await prisma.carddavDevice.update({ data: { pausedAt: new Date() }, where: { id: deviceId } });

    await assert.rejects(
      assertDeviceMayWrite(prisma, deviceId),
      (error: unknown) =>
        error instanceof DevicePausedError &&
        error.retryAfterSeconds === CARDDAV_LIMITS.guardRetryAfterSeconds,
    );
  });

  it("commits the write that crossed the line and refuses the next", async () => {
    const { deviceId } = await newDevice();
    await seedWrites(deviceId, "delete", CARDDAV_LIMITS.guardMaxDeletes);

    await prisma.$transaction(async (tx) => {
      await assertDeviceMayWrite(tx as never, deviceId);
      await recordDeviceWrite(tx as never, deviceId, "delete");
    });

    assert.equal(await isPaused(deviceId), true);
    await assert.rejects(assertDeviceMayWrite(prisma, deviceId), DevicePausedError);
  });

  it("leaves neither a row nor a pause when the transaction rolls back", async () => {
    const { deviceId } = await newDevice();
    await seedWrites(deviceId, "delete", CARDDAV_LIMITS.guardMaxDeletes);

    await assert.rejects(
      prisma.$transaction(async (tx) => {
        await recordDeviceWrite(tx as never, deviceId, "delete");
        throw new Error("rollback");
      }),
      ROLLBACK_PATTERN,
    );

    assert.equal(await isPaused(deviceId), false);
    assert.equal(
      await prisma.carddavDeviceWrite.count({ where: { deviceId } }),
      CARDDAV_LIMITS.guardMaxDeletes,
    );
  });

  it("lets a resumed device write again", async () => {
    const { ctx, deviceId } = await newDevice();
    await seedWrites(deviceId, "delete", CARDDAV_LIMITS.guardMaxDeletes + 1);
    await prisma.carddavDevice.update({ data: { pausedAt: new Date() }, where: { id: deviceId } });

    // Loaded here: the auth module reads its secrets when it is first imported, after `loadTestEnv`.
    const { resumeCarddavDevice } = await import("../../services/carddav/devices.js");
    await resumeCarddavDevice(ctx, deviceId);

    await assertDeviceMayWrite(prisma, deviceId);
    await recordDeviceWrite(prisma, deviceId, "delete");
    assert.equal(await isPaused(deviceId), false, "resume cleared the counts that paused it");
  });

  it("prunes rows older than a day and keeps newer ones", async () => {
    const { deviceId } = await newDevice();
    await seedWrites(deviceId, "edit", 3, 25 * 60);
    await seedWrites(deviceId, "edit", 2, 5);

    const pruned = await pruneDeviceWrites(prisma);

    assert.ok(pruned >= 3);
    assert.equal(await prisma.carddavDeviceWrite.count({ where: { deviceId } }), 2);
  });

  it("rejects an unknown kind at the database", async () => {
    const { deviceId } = await newDevice();
    await assert.rejects(
      prisma.carddavDeviceWrite.create({ data: { deviceId, kind: "rename" } }),
      CHECK_VIOLATION_PATTERN,
    );
  });
});
