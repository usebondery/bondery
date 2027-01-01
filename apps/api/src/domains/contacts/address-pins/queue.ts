import { wakeAddressPinWorker } from "../../../lib/jobs/address-pin-jobs.js";
import logger from "../../../lib/platform/logger.js";
import { deferSyncWake } from "../../../lib/sync/pending-wakes.js";
import type { SyncedWrite } from "../../../lib/sync/synced-write.js";

/**
 * An import saves its contacts in several requests. A pause this short between two of them does not
 * end the run, so the user sees one progress count for one import.
 */
const RUN_PAUSE_SECONDS = 10;

/** The run that new lookups join: the one still at work, or a new one. */
async function openRun(sw: SyncedWrite): Promise<string> {
  const lockName = `address-pins:${sw.userId}`;
  await sw.db.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lockName}, 0))`;

  const [current] = await sw.db.$queryRaw<{ run_id: string }[]>`
    SELECT run_id FROM address_geocode_queue
    WHERE user_id = ${sw.userId}::uuid
      AND (
        status = 'pending'
        OR GREATEST(created_at, finished_at) > NOW() - make_interval(secs => ${RUN_PAUSE_SECONDS})
      )
    ORDER BY created_at DESC, address_id DESC
    LIMIT 1
  `;
  if (current) {
    return current.run_id;
  }

  // The pins of an earlier run are on the map. Their rows only served its progress count.
  await sw.db.addressGeocodeQueue.deleteMany({ where: { status: "found", userId: sw.userId } });
  return crypto.randomUUID();
}

/**
 * Queues the map pin lookup of new addresses in the transaction that inserts them, and starts the
 * worker after the commit. So a saved address always has its lookup, and a slow map service never
 * holds up the save (docs/adr/0050).
 */
export async function queueAddressPins(sw: SyncedWrite, addressIds: string[]): Promise<void> {
  if (addressIds.length === 0) {
    return;
  }
  const runId = await openRun(sw);
  await sw.db.addressGeocodeQueue.createMany({
    data: addressIds.map((addressId) => ({ addressId, runId, userId: sw.userId })),
  });
  deferSyncWake(sw.db, () => {
    wakeAddressPinWorker(sw.userId).catch((error: unknown) => {
      logger.error({ err: error, userId: sw.userId }, "address-pins.wake failed");
    });
  });
}

export { RUN_PAUSE_SECONDS };
