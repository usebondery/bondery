import type { FastifyBaseLogger } from "fastify";
import { reconcileUntilDone } from "./reconcile-until-done.js";

/**
 * Body of the `carddav-first-build` job. Builds every card of a new address book in chunks, so
 * the first device request finds a ready book. A busy lock means another caller is building:
 * the job ends, and the next DAV request continues the stored rebuild cursor.
 *
 * @param userId User who connected the first device.
 */
async function runCarddavFirstBuild(userId: string, log: FastifyBaseLogger): Promise<void> {
  const outcome = await reconcileUntilDone(userId);
  log.info({ outcome, userId }, "carddav.first-build finished");
}

export { runCarddavFirstBuild };
