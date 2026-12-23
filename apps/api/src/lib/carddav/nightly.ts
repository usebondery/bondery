import { prisma } from "@bondery/db";
import type { FastifyBaseLogger } from "fastify";
import { AddressBookLockTimeoutError } from "./address-book-lock.js";
import { repairCardDrift } from "./drift-repair.js";
import { pruneCardVersions, pruneTombstones } from "./prune.js";
import { reconcileUntilDone } from "./reconcile-until-done.js";
import { pruneDeviceWrites } from "./write-guard.js";

/** What one nightly run did, summed over all users. Holds counts only, no personal data. */
interface NightlySummary {
  /** Mass-change guard rows deleted. */
  deviceWritesPruned: number;
  /** Cards the drift repair wrote. A healthy system reports 0. */
  drift: number;
  /** Users whose work threw. The run went on with the next user. */
  failed: number;
  /** Users left for tomorrow because another caller held the address-book lock. */
  skipped: number;
  tombstonesPruned: number;
  users: number;
  versionsPruned: number;
}

/** Users who connected at least one device. */
async function listUsersWithDevices(): Promise<string[]> {
  const rows = await prisma.carddavDevice.findMany({
    distinct: ["userId"],
    orderBy: { userId: "asc" },
    select: { userId: true },
  });
  return rows.map((row) => row.userId);
}

interface UserResult {
  drift: number;
  tombstonesPruned: number;
  versionsPruned: number;
}

/** Reconcile, drift repair and both prunes for one user. Null when the user is skipped. */
async function runUserMaintenance(
  userId: string,
  log: FastifyBaseLogger,
): Promise<UserResult | null> {
  if ((await reconcileUntilDone(userId)) === "busy") {
    return null;
  }

  const drift = await repairCardDrift(userId);
  if (drift > 0) {
    // A non-zero count means a write skipped `sync_change_log`, raw SQL, or a manual data fix.
    log.warn({ count: drift, userId }, "carddav.drift");
  }
  const versionsPruned = await pruneCardVersions(userId);
  const tombstonesPruned = await pruneTombstones(userId);
  return { drift, tombstonesPruned, versionsPruned };
}

/**
 * Body of the `carddav-reconcile-full` job. For each user with a device, one at a time:
 * reconcile to the end of the change log, repair drift, prune card versions, prune tombstones.
 * One user's failure is logged and the run continues.
 */
async function runCarddavNightly(log: FastifyBaseLogger): Promise<NightlySummary> {
  const startedAt = Date.now();
  const userIds = await listUsersWithDevices();
  const summary: NightlySummary = {
    deviceWritesPruned: await pruneDeviceWrites(prisma),
    drift: 0,
    failed: 0,
    skipped: 0,
    tombstonesPruned: 0,
    users: userIds.length,
    versionsPruned: 0,
  };

  for (const userId of userIds) {
    try {
      const result = await runUserMaintenance(userId, log);
      if (result) {
        summary.drift += result.drift;
        summary.versionsPruned += result.versionsPruned;
        summary.tombstonesPruned += result.tombstonesPruned;
      } else {
        summary.skipped += 1;
        log.info({ userId }, "carddav.nightly skipped user: address book is busy");
      }
    } catch (error) {
      if (error instanceof AddressBookLockTimeoutError) {
        summary.skipped += 1;
        log.warn({ userId }, "carddav.nightly skipped user: address-book lock timed out");
        continue;
      }
      summary.failed += 1;
      log.error({ err: error, userId }, "carddav.nightly failed for user");
    }
  }

  log.info({ ...summary, durationMs: Date.now() - startedAt }, "carddav.nightly complete");
  return summary;
}

export type { NightlySummary };
export { runCarddavNightly };
