/**
 * Next LinkedIn run window for one user, across every computer.
 * Abandoned runs do not hold the window.
 */

import type { Prisma, PrismaClient } from "@bondery/db";
import type { BridgeRunLeaseRequest } from "@bondery/schemas/bridge";

/** Minimum time between run starts for one user and connector. */
const BRIDGE_RUN_MIN_GAP_MS = 20 * 60 * 60 * 1000;

/** A `running` row older than this is closed as `abandoned` inside acquire. */
const BRIDGE_RUN_ABANDON_AFTER_MS = 6 * 60 * 60 * 1000;

type BridgeRunWindow =
  | {
      lastRunDeviceName: null;
      lastRunStartedAt: null;
      nextAllowedAt: string;
    }
  | {
      lastRunDeviceName: string;
      lastRunStartedAt: string;
      nextAllowedAt: string;
    };

type RunLookup = Pick<Prisma.TransactionClient, "bridgeRun"> | Pick<PrismaClient, "bridgeRun">;

function windowFromStart(startedAt: Date, deviceName: string): BridgeRunWindow {
  return {
    lastRunDeviceName: deviceName,
    lastRunStartedAt: startedAt.toISOString(),
    nextAllowedAt: new Date(startedAt.getTime() + BRIDGE_RUN_MIN_GAP_MS).toISOString(),
  };
}

async function bridgeRunWindow(
  db: RunLookup,
  userId: string,
  connector: BridgeRunLeaseRequest["connector"],
): Promise<BridgeRunWindow> {
  const last = await db.bridgeRun.findFirst({
    orderBy: [{ startedAt: "desc" }, { id: "desc" }],
    select: { device: { select: { name: true } }, startedAt: true },
    where: { connector, status: { not: "abandoned" }, userId },
  });
  if (!last) {
    return {
      lastRunDeviceName: null,
      lastRunStartedAt: null,
      nextAllowedAt: new Date().toISOString(),
    };
  }
  return windowFromStart(last.startedAt, last.device.name);
}

function runStartsTooSoon(window: BridgeRunWindow, nowMs: number): boolean {
  if (window.lastRunStartedAt === null) {
    return false;
  }
  return nowMs - Date.parse(window.lastRunStartedAt) < BRIDGE_RUN_MIN_GAP_MS;
}

export type { BridgeRunWindow };
export { BRIDGE_RUN_ABANDON_AFTER_MS, BRIDGE_RUN_MIN_GAP_MS, bridgeRunWindow, runStartsTooSoon };
