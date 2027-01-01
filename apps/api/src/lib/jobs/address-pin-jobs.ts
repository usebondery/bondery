import { isMapsConfigured } from "../integrations/mapy-client.js";
import { getBoss } from "./boss.js";

/** Looks up the map pins of one user. */
const ADDRESS_PIN_QUEUE = "address-pin-lookup";
/** Wakes the users whose lookups are due. */
const ADDRESS_PIN_SWEEP_QUEUE = "address-pin-sweep";

const ADDRESS_PIN_SWEEP_CRON = "*/5 * * * *";

/**
 * One running and one waiting job per `singletonKey`. The waiting one matters: an import that adds
 * addresses while the job reads its last batch still gets a job of its own. There is no retry,
 * because the queue rows hold the work and the sweep finds them again.
 */
const ADDRESS_PIN_QUEUE_OPTIONS = { policy: "stately", retryLimit: 0 } as const;

interface AddressPinPayload {
  userId: string;
}

/**
 * Starts the lookups of a user. A caller may ignore a failure: the rows are saved, and the sweep
 * starts the work a few minutes later.
 */
async function wakeAddressPinWorker(userId: string): Promise<void> {
  if (!isMapsConfigured()) {
    return;
  }
  const payload: AddressPinPayload = { userId };
  await getBoss().send(ADDRESS_PIN_QUEUE, payload, { singletonKey: userId });
}

export type { AddressPinPayload };
export {
  ADDRESS_PIN_QUEUE,
  ADDRESS_PIN_QUEUE_OPTIONS,
  ADDRESS_PIN_SWEEP_CRON,
  ADDRESS_PIN_SWEEP_QUEUE,
  wakeAddressPinWorker,
};
