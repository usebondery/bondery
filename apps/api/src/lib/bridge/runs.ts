/**
 * Run lease and finish.
 *
 * Acquire takes a transaction advisory lock on `(userId, connector)`.
 * Inside the lock it closes a `running` row older than 6 hours, then refuses
 * a start when a non-abandoned run began less than 20 hours ago.
 * A partial unique index would stop two `running` rows. It would not make
 * the reap, the 20-hour read, and the insert one decision.
 */

import { prisma } from "@bondery/db";
import { generateId } from "@bondery/helpers/ids";
import type {
  BridgeConnector,
  BridgeRunFinishRequest,
  BridgeRunLeaseResponse,
  BridgeRunListItem,
  BridgeTrigger,
} from "@bondery/schemas/bridge";
import { conflict, notFound } from "../platform/errors/http-errors.js";
import { BRIDGE_RUN_ABANDON_AFTER_MS, bridgeRunWindow, runStartsTooSoon } from "./schedule.js";

type LeaseInput = {
  connector: BridgeConnector;
  deviceId: string;
  trigger: BridgeTrigger;
  userId: string;
};

type FinishInput = {
  deviceId: string;
  errorCode: BridgeRunFinishRequest["errorCode"];
  runId: string;
  status: BridgeRunFinishRequest["status"];
  userId: string;
};

function toBridgeRunListItem(row: {
  connector: string;
  deviceId: string;
  discovered: number;
  enriched: number;
  errorCode: string | null;
  failed: number;
  finishedAt: Date | null;
  id: string;
  imported: number;
  startedAt: Date;
  status: string;
  trigger: string;
}): BridgeRunListItem {
  return {
    connector: row.connector as BridgeRunListItem["connector"],
    deviceId: row.deviceId,
    discovered: row.discovered,
    enriched: row.enriched,
    errorCode: row.errorCode,
    failed: row.failed,
    finishedAt: row.finishedAt ? row.finishedAt.toISOString() : null,
    id: row.id,
    imported: row.imported,
    startedAt: row.startedAt.toISOString(),
    status: row.status as BridgeRunListItem["status"],
    trigger: row.trigger as BridgeRunListItem["trigger"],
  };
}

/** Open one run, or return 409 when this user and connector must wait. */
export async function acquireBridgeRun(input: LeaseInput): Promise<BridgeRunLeaseResponse> {
  const run = await prisma.$transaction(async (tx) => {
    // The lock function returns void. $queryRaw cannot deserialize void, so this uses $executeRaw.
    await tx.$executeRaw`
      SELECT pg_advisory_xact_lock(hashtext(${input.userId}), hashtext(${input.connector}))
    `;

    const abandonBefore = new Date(Date.now() - BRIDGE_RUN_ABANDON_AFTER_MS);
    await tx.bridgeRun.updateMany({
      data: { finishedAt: new Date(), status: "abandoned" },
      where: {
        connector: input.connector,
        startedAt: { lt: abandonBefore },
        status: "running",
        userId: input.userId,
      },
    });

    const window = await bridgeRunWindow(tx, input.userId, input.connector);
    if (
      runStartsTooSoon(window, Date.now()) &&
      window.lastRunDeviceName &&
      window.lastRunStartedAt
    ) {
      throw conflict("A sync run started too recently", "bridge_run_too_soon", {
        lastRunDeviceName: window.lastRunDeviceName,
        lastRunStartedAt: window.lastRunStartedAt,
        nextAllowedAt: window.nextAllowedAt,
      });
    }

    return tx.bridgeRun.create({
      data: {
        connector: input.connector,
        deviceId: input.deviceId,
        id: generateId(),
        startedAt: new Date(),
        status: "running",
        trigger: input.trigger,
        userId: input.userId,
      },
      select: {
        connector: true,
        deviceId: true,
        id: true,
        startedAt: true,
        status: true,
        trigger: true,
      },
    });
  });

  return {
    run: {
      connector: input.connector,
      deviceId: run.deviceId,
      id: run.id,
      startedAt: run.startedAt.toISOString(),
      status: "running",
      trigger: input.trigger,
    },
  };
}

/** Close a running run. Counts stay at the values the server stored. */
export async function finishBridgeRun(input: FinishInput): Promise<{ run: BridgeRunListItem }> {
  const closed = await prisma.bridgeRun.updateMany({
    data: {
      errorCode: input.errorCode,
      finishedAt: new Date(),
      status: input.status,
    },
    where: {
      deviceId: input.deviceId,
      id: input.runId,
      status: "running",
      userId: input.userId,
    },
  });
  if (closed.count === 0) {
    const existing = await prisma.bridgeRun.findFirst({
      select: { id: true },
      where: { deviceId: input.deviceId, id: input.runId, userId: input.userId },
    });
    if (!existing) {
      throw notFound("Sync run not found", "bridge_run_not_found");
    }
    throw conflict("This sync run is already closed", "bridge_run_not_running");
  }

  const row = await prisma.bridgeRun.findFirst({
    where: { deviceId: input.deviceId, id: input.runId, userId: input.userId },
  });
  if (!row) {
    throw notFound("Sync run not found", "bridge_run_not_found");
  }
  return { run: toBridgeRunListItem(row) };
}

export { toBridgeRunListItem };
