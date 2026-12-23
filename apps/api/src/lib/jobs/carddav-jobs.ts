import type { FastifyBaseLogger } from "fastify";
import logger from "../platform/logger.js";
import { getBoss } from "./boss.js";

const CARDDAV_FIRST_BUILD_QUEUE = "carddav-first-build";
const CARDDAV_RECONCILE_FULL_QUEUE = "carddav-reconcile-full";

/** Nightly run at 03:50 UTC, after the other nightly jobs. */
const CARDDAV_RECONCILE_FULL_CRON = "50 3 * * *";

interface CarddavFirstBuildPayload {
  userId: string;
}

/**
 * Queues the first build of a user's address book. The queue allows one queued or active job per
 * `singletonKey`, so repeated device creates collapse into one build. A failure to enqueue is
 * logged and never reaches the caller: the first DAV request builds the book itself.
 */
async function enqueueCarddavFirstBuild(
  userId: string,
  log: FastifyBaseLogger | undefined,
): Promise<void> {
  try {
    const payload: CarddavFirstBuildPayload = { userId };
    await getBoss().send(CARDDAV_FIRST_BUILD_QUEUE, payload, { singletonKey: userId });
  } catch (error) {
    (log ?? logger).error({ err: error, userId }, "carddav.first-build enqueue failed");
  }
}

export type { CarddavFirstBuildPayload };
export {
  CARDDAV_FIRST_BUILD_QUEUE,
  CARDDAV_RECONCILE_FULL_CRON,
  CARDDAV_RECONCILE_FULL_QUEUE,
  enqueueCarddavFirstBuild,
};
