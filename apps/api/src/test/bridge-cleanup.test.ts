/**
 * Bridge retention with a frozen clock.
 * A run at exactly 90 days stays. A device at exactly 180 days stays.
 */
import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { prisma } from "@bondery/db";
import { generateId } from "@bondery/helpers/ids";
import { loadTestEnv } from "./load-test-env.js";

loadTestEnv();

const { runBridgeCleanup } = await import("../lib/bridge/cleanup.js");

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-06-01T00:00:00.000Z");
const RUN_EDGE = new Date(NOW.getTime() - 90 * DAY_MS);
const DEVICE_EDGE = new Date(NOW.getTime() - 180 * DAY_MS);
const ALREADY_SIGNED_OUT = new Date("2025-01-01T00:00:00.000Z");

describe("bridge cleanup", () => {
  const userId = generateId();

  after(async () => {
    await prisma.user.deleteMany({ where: { id: userId } });
  });

  it("deletes runs older than 90 days and signs out devices unseen for 180 days", async () => {
    const expiredRunId = generateId();
    const keptRunId = generateId();
    const idleDeviceId = generateId();
    const edgeDeviceId = generateId();
    const signedOutDeviceId = generateId();

    await prisma.user.create({
      data: {
        email: `bridge-cleanup-${userId}@example.test`,
        emailVerified: true,
        id: userId,
        name: "Casey Quinn",
      },
    });

    await prisma.bridgeDevice.create({
      data: {
        appVersion: "0.1.0",
        id: idleDeviceId,
        installId: generateId(),
        lastSeenAt: new Date(DEVICE_EDGE.getTime() - 1),
        name: "Studio Mac",
        oauthGrantId: generateId(),
        platform: "macos",
        userId,
      },
    });
    await prisma.bridgeDevice.create({
      data: {
        appVersion: "0.1.0",
        id: edgeDeviceId,
        installId: generateId(),
        lastSeenAt: DEVICE_EDGE,
        name: "Travel PC",
        platform: "macos",
        userId,
      },
    });
    await prisma.bridgeDevice.create({
      data: {
        appVersion: "0.1.0",
        id: signedOutDeviceId,
        installId: generateId(),
        lastSeenAt: new Date(DEVICE_EDGE.getTime() - DAY_MS),
        name: "Old Mac",
        oauthGrantId: generateId(),
        platform: "macos",
        signedOutAt: ALREADY_SIGNED_OUT,
        userId,
      },
    });

    await prisma.bridgeRun.create({
      data: {
        connector: "linkedin",
        deviceId: idleDeviceId,
        id: expiredRunId,
        items: {
          create: { handle: "casey-quinn", kind: "connection", outcome: "created" },
        },
        startedAt: new Date(RUN_EDGE.getTime() - 1),
        status: "ok",
        trigger: "schedule",
        userId,
      },
    });
    await prisma.bridgeRun.create({
      data: {
        connector: "linkedin",
        deviceId: edgeDeviceId,
        id: keptRunId,
        items: {
          create: { handle: "jordan-blake", kind: "connection", outcome: "created" },
        },
        startedAt: RUN_EDGE,
        status: "ok",
        trigger: "schedule",
        userId,
      },
    });

    await runBridgeCleanup(NOW);

    assert.equal(await prisma.bridgeRun.findUnique({ where: { id: expiredRunId } }), null);
    assert.equal(await prisma.bridgeRunItem.findFirst({ where: { runId: expiredRunId } }), null);
    const kept = await prisma.bridgeRun.findUnique({ where: { id: keptRunId } });
    assert.ok(kept);
    assert.equal(await prisma.bridgeRunItem.count({ where: { runId: keptRunId } }), 1);

    const idle = await prisma.bridgeDevice.findUniqueOrThrow({ where: { id: idleDeviceId } });
    assert.equal(idle.signedOutAt?.toISOString(), NOW.toISOString());
    const edge = await prisma.bridgeDevice.findUniqueOrThrow({ where: { id: edgeDeviceId } });
    assert.equal(edge.signedOutAt, null);
    const already = await prisma.bridgeDevice.findUniqueOrThrow({
      where: { id: signedOutDeviceId },
    });
    assert.equal(already.signedOutAt?.toISOString(), ALREADY_SIGNED_OUT.toISOString());
  });
});
