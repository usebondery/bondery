import { prisma } from "@bondery/db";
import type { FastifyBaseLogger } from "fastify";
import { type AddressPin, findAddressPin } from "../../../lib/contacts/find-address-pin.js";
import { isMapsConfigured } from "../../../lib/integrations/mapy-client.js";
import { wakeAddressPinWorker } from "../../../lib/jobs/address-pin-jobs.js";
import { mapInBatches } from "../../../lib/platform/map-in-batches.js";
import { type SyncedWrite, withSyncedWrite } from "../../../lib/sync/synced-write.js";
import { lockPeople, putAddressOnMap } from "./put-on-map.js";

const BATCH_SIZE = 10;
/** Requests to the map service at the same time, for one user. */
const LOOKUP_CONCURRENCY = 5;
/**
 * A claimed row comes back after this time, so a worker that stops loses nothing. It is longer than
 * a batch takes when every request runs into its timeout.
 */
const LEASE_MINUTES = 2;
/** One user works this long, then lets the next one go first. */
const TURN_MS = 60_000;
/** The wait after a failed lookup doubles from 2 minutes up to 2^4 minutes. */
const MAX_BACKOFF_EXPONENT = 4;

const LOCATE_SELECT = {
  addressCity: true,
  addressCountry: true,
  addressCountryCode: true,
  addressLine1: true,
  addressPostalCode: true,
  addressState: true,
  id: true,
  latitude: true,
  personId: true,
  sortOrder: true,
  timezone: true,
  value: true,
} as const;

/** The parts that decide where an address is. */
const PLACE_KEYS = [
  "addressCity",
  "addressCountry",
  "addressLine1",
  "addressPostalCode",
  "addressState",
  "value",
] as const;

type QueuedAddress = Awaited<ReturnType<typeof readAddresses>>[number];
type Answer = { address: QueuedAddress; pin: AddressPin | null };

function readAddresses(db: SyncedWrite["db"], userId: string, ids: string[]) {
  return db.peopleAddress.findMany({
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    select: LOCATE_SELECT,
    where: { geocodeLookup: { status: "pending" }, id: { in: ids }, userId },
  });
}

/** Takes the next due lookups. Two workers never take the same row. */
async function claimBatch(userId: string): Promise<string[]> {
  const rows = await prisma.$queryRaw<{ address_id: string }[]>`
    UPDATE address_geocode_queue
    SET attempts = attempts + 1,
        next_attempt_at = NOW() + make_interval(mins => ${LEASE_MINUTES}),
        updated_at = NOW()
    WHERE address_id IN (
      SELECT address_id FROM address_geocode_queue
      WHERE user_id = ${userId}::uuid AND status = 'pending' AND next_attempt_at <= NOW()
      ORDER BY next_attempt_at, created_at, address_id
      LIMIT ${BATCH_SIZE}
      FOR UPDATE SKIP LOCKED
    )
    RETURNING address_id
  `;
  return rows.map((row) => row.address_id);
}

/** Keeps the rows pending and tries them again later. */
async function postpone(addressIds: string[]): Promise<void> {
  await prisma.$executeRaw`
    UPDATE address_geocode_queue
    SET failed_at = NOW(),
        next_attempt_at =
          NOW() + make_interval(mins => POWER(2, LEAST(attempts, ${MAX_BACKOFF_EXPONENT}))::int),
        updated_at = NOW()
    WHERE address_id = ANY(${addressIds}::uuid[]) AND status = 'pending'
  `;
}

function isSamePlace(left: QueuedAddress, right: QueuedAddress): boolean {
  return PLACE_KEYS.every((key) => left[key] === right[key]);
}

/**
 * Saves the answers. The user may have changed or deleted an address during the lookup, so each
 * one is read again under the lock of its contact. An answer for an old text is dropped, and the
 * new text gets its own lookup.
 */
async function saveAnswers(userId: string, answers: Answer[]): Promise<void> {
  await withSyncedWrite({ user: { id: userId } }, async (sw) => {
    const ids = answers.map(({ address }) => address.id);
    await lockPeople(
      sw,
      answers.map(({ address }) => address.personId),
    );
    const storedById = new Map(
      (await readAddresses(sw.db, userId, ids)).map((row) => [row.id, row]),
    );

    for (const { address, pin } of answers) {
      const stored = storedById.get(address.id);
      if (!stored) {
        continue;
      }
      if (!isSamePlace(stored, address)) {
        await sw.db.addressGeocodeQueue.updateMany({
          data: { failedAt: null, nextAttemptAt: new Date() },
          where: { addressId: address.id },
        });
        continue;
      }
      if (pin) {
        await putAddressOnMap(sw, stored, pin);
      }
      await sw.db.addressGeocodeQueue.updateMany({
        data: {
          failedAt: null,
          finishedAt: new Date(),
          status: pin ? "found" : "not_found",
        },
        where: { addressId: address.id },
      });
    }
  });
}

/** Looks up one batch. Returns false when there is nothing more to do now. */
async function lookUpBatch(userId: string, log: FastifyBaseLogger): Promise<boolean> {
  const ids = await claimBatch(userId);
  if (ids.length === 0) {
    return false;
  }

  const answers: Answer[] = [];
  const failedIds: string[] = [];
  const addresses = await readAddresses(prisma, userId, ids);
  await mapInBatches(addresses, LOOKUP_CONCURRENCY, async (address) => {
    try {
      answers.push({ address, pin: await findAddressPin(address) });
    } catch (error) {
      failedIds.push(address.id);
      log.warn({ addressId: address.id, err: error, userId }, "address-pins.lookup no answer");
    }
  });

  if (failedIds.length > 0) {
    await postpone(failedIds);
  }
  if (answers.length > 0) {
    await saveAnswers(
      userId,
      answers.sort((left, right) => left.address.sortOrder - right.address.sortOrder),
    );
  }
  // No answer at all means that the map service is down. The sweep comes back later.
  return answers.length > 0 || failedIds.length === 0;
}

/** Looks up the map pins of a user until none is due, or until the turn is over. */
export async function lookUpAddressPins(userId: string, log: FastifyBaseLogger): Promise<void> {
  if (!isMapsConfigured()) {
    return;
  }
  const turnEnd = Date.now() + TURN_MS;
  while (await lookUpBatch(userId, log)) {
    if (Date.now() > turnEnd) {
      await wakeAddressPinWorker(userId);
      return;
    }
  }
}

/** Wakes every user with a due lookup: after an outage, a restart or a missed wake. */
export async function sweepAddressPins(): Promise<void> {
  if (!isMapsConfigured()) {
    return;
  }
  const due = await prisma.addressGeocodeQueue.findMany({
    distinct: ["userId"],
    select: { userId: true },
    where: { nextAttemptAt: { lte: new Date() }, status: "pending" },
  });
  for (const { userId } of due) {
    await wakeAddressPinWorker(userId);
  }
}
