import { prisma } from "@bondery/db";
import type { FastifyBaseLogger } from "fastify";
import { reconcileUntilDone } from "./reconcile-until-done.js";

/**
 * Body of the `carddav-first-build` job. Builds every card of a new address book in chunks, so
 * the first device request finds a ready book. A busy lock means another caller is building:
 * the job ends, and the next DAV request continues the stored rebuild cursor.
 *
 * The job does nothing when the user has no device any more. Removing the last device clears the
 * address book, and a build that ran after it would fill the book again for nobody.
 *
 * @param userId User who connected the first device.
 */
async function runCarddavFirstBuild(userId: string, log: FastifyBaseLogger): Promise<void> {
  const hasDevice = (await prisma.carddavDevice.count({ take: 1, where: { userId } })) > 0;
  if (!hasDevice) {
    log.info({ userId }, "carddav.first-build skipped: no device");
    return;
  }

  const outcome = await reconcileUntilDone(userId);
  log.info({ outcome, userId }, "carddav.first-build finished");
}

export { runCarddavFirstBuild };
