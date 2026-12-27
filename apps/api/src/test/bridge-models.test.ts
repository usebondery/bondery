/**
 * Deleting a user removes Bridge rows through the foreign keys.
 */

import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { prisma } from "@bondery/db";
import { generateId } from "@bondery/helpers/ids";
import { loadTestEnv } from "./load-test-env.js";

loadTestEnv();

describe("bridge model cascade", () => {
  const userId = generateId();

  after(async () => {
    await prisma.user.deleteMany({ where: { id: userId } });
  });

  it("removes device, connector, run, and run item when the user is deleted", async () => {
    const deviceId = generateId();
    const runId = generateId();
    const installId = generateId();

    await prisma.user.create({
      data: {
        email: `bridge-cascade-${userId}@example.test`,
        emailVerified: true,
        id: userId,
        name: "Bridge Cascade",
      },
    });
    await prisma.bridgeDevice.create({
      data: {
        appVersion: "0.1.0",
        connectors: {
          create: {
            accountLabel: "Ada Lovelace",
            connector: "linkedin",
            status: "watching",
          },
        },
        id: deviceId,
        installId,
        lastSeenAt: new Date(),
        name: "Test computer",
        platform: "macos",
        runs: {
          create: {
            connector: "linkedin",
            id: runId,
            items: {
              create: {
                handle: "ada-lovelace",
                kind: "connection",
                outcome: "created",
              },
            },
            startedAt: new Date(),
            status: "ok",
            trigger: "manual",
            userId,
          },
        },
        userId,
      },
    });

    await prisma.user.delete({ where: { id: userId } });

    assert.equal(await prisma.bridgeDevice.count({ where: { id: deviceId } }), 0);
    assert.equal(await prisma.bridgeDeviceConnector.count({ where: { deviceId } }), 0);
    assert.equal(await prisma.bridgeRun.count({ where: { id: runId } }), 0);
    assert.equal(await prisma.bridgeRunItem.count({ where: { runId } }), 0);
  });
});
