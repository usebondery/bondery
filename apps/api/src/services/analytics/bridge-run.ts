/**
 * One product event when a Bridge client closes a run.
 * The 6-hour reaper does not call this.
 */

import { prisma } from "@bondery/db";
import type { BridgeRunListItem } from "@bondery/schemas/bridge";
import type { DomainContext } from "../../domains/_shared/context.js";
import logger from "../../lib/platform/logger.js";
import { captureProductEvent } from "./posthog-capture.js";

const BRIDGE_SYNC_RUN_COMPLETE_EVENT = "bridge:sync_run_complete";

export async function captureBridgeSyncRunComplete(
  ctx: DomainContext,
  run: BridgeRunListItem,
): Promise<void> {
  if (!run.finishedAt) {
    return;
  }
  try {
    const device = await prisma.bridgeDevice.findFirst({
      select: { appVersion: true },
      where: { id: run.deviceId, userId: ctx.user.id },
    });
    if (!device) {
      return;
    }
    const startedAt = Date.parse(run.startedAt);
    const finishedAt = Date.parse(run.finishedAt);
    await captureProductEvent(ctx, BRIDGE_SYNC_RUN_COMPLETE_EVENT, {
      app_version: device.appVersion,
      connector: run.connector,
      discovered_count: run.discovered,
      enriched_count: run.enriched,
      failed_count: run.failed,
      imported_count: run.imported,
      run_duration_ms: Math.max(0, finishedAt - startedAt),
      run_status: run.status,
    });
  } catch (error) {
    logger.error({ err: error, runId: run.id }, "Bridge run event was not captured");
  }
}
