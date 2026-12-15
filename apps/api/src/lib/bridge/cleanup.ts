/**
 * Daily Bridge retention.
 * A run is deleted when `startedAt` is more than 90 days before `now`.
 * A device is signed out when `lastSeenAt` is more than 180 days before `now`.
 */

import { prisma } from "@bondery/db";
import { revokeOAuthGrant } from "./grant.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const RUN_RETENTION_MS = 90 * DAY_MS;
const DEVICE_IDLE_MS = 180 * DAY_MS;

type BridgeCleanupResult = {
  deletedRuns: number;
  signedOutDevices: number;
};

export async function runBridgeCleanup(now: Date): Promise<BridgeCleanupResult> {
  const deleted = await prisma.bridgeRun.deleteMany({
    where: { startedAt: { lt: new Date(now.getTime() - RUN_RETENTION_MS) } },
  });

  const stale = await prisma.bridgeDevice.findMany({
    select: { id: true, oauthGrantId: true },
    where: {
      lastSeenAt: { lt: new Date(now.getTime() - DEVICE_IDLE_MS) },
      signedOutAt: null,
    },
  });

  for (const device of stale) {
    if (device.oauthGrantId) {
      await revokeOAuthGrant(device.oauthGrantId);
    }
    await prisma.bridgeDevice.update({
      data: { signedOutAt: now },
      where: { id: device.id },
    });
  }

  return { deletedRuns: deleted.count, signedOutDevices: stale.length };
}

export type { BridgeCleanupResult };
