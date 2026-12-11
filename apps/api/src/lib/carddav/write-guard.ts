import type { PrismaClient } from "@bondery/db";
import { CARDDAV_LIMITS } from "@bondery/schemas";
import logger from "../platform/logger.js";

/** What a device write did. Only edits that changed the projection or extras count as `edit`. */
type DeviceWriteKind = "create" | "delete" | "edit";

/** Days a guard row stays. The window is minutes, so a day leaves room for review. */
const DEVICE_WRITE_RETENTION_DAYS = 1;

/**
 * Thrown when a paused device tries to write. The route answers 503 with `Retry-After`. The user
 * resumes the device in Settings, which clears the pause sooner.
 */
class DevicePausedError extends Error {
  readonly retryAfterSeconds: number;

  constructor(deviceId: string, retryAfterSeconds: number = CARDDAV_LIMITS.guardRetryAfterSeconds) {
    super(`CardDAV device ${deviceId} is paused after unusual activity`);
    this.name = "DevicePausedError";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/**
 * Refuses a write from a paused device. Call it first in the write transaction, before any
 * change. Reads are never refused.
 *
 * @throws DevicePausedError When the mass-change guard paused the device.
 */
async function assertDeviceMayWrite(tx: PrismaClient, deviceId: string): Promise<void> {
  const device = await tx.carddavDevice.findUniqueOrThrow({
    select: { pausedAt: true },
    where: { id: deviceId },
  });
  if (device.pausedAt) {
    throw new DevicePausedError(deviceId);
  }
}

interface WindowCounts {
  deletes: number;
  writes: number;
}

/** Counts this device's guard rows inside the window, by the database clock. */
async function countWindow(tx: PrismaClient, deviceId: string): Promise<WindowCounts> {
  const rows = await tx.$queryRaw<{ kind: string; total: number }[]>`
    SELECT kind, count(*)::int AS total
    FROM carddav_device_writes
    WHERE device_id = ${deviceId}::uuid
      AND created_at > now() - make_interval(mins => ${CARDDAV_LIMITS.guardWindowMinutes})
    GROUP BY kind
  `;
  const counts: WindowCounts = { deletes: 0, writes: 0 };
  for (const row of rows) {
    if (row.kind === "delete") {
      counts.deletes += row.total;
    } else {
      counts.writes += row.total;
    }
  }
  return counts;
}

/**
 * True while the device is inside its setup window, by the database clock. A first sync uploads
 * the phone's local-only contacts, which is a burst of creates the steady limit would pause.
 */
async function isInSetupWindow(tx: PrismaClient, deviceId: string): Promise<boolean> {
  const [row] = await tx.$queryRaw<{ is_new: boolean }[]>`
    SELECT created_at > now() - make_interval(hours => ${CARDDAV_LIMITS.guardSetupWindowHours})
      AS is_new
    FROM carddav_devices
    WHERE id = ${deviceId}::uuid
  `;
  return row?.is_new === true;
}

/** True when the counts pass a limit. Reads the device age only when the steady write limit is passed. */
async function isOverLimit(
  tx: PrismaClient,
  deviceId: string,
  counts: WindowCounts,
): Promise<boolean> {
  if (counts.deletes > CARDDAV_LIMITS.guardMaxDeletes) {
    return true;
  }
  if (counts.writes <= CARDDAV_LIMITS.guardMaxWrites) {
    return false;
  }
  if (await isInSetupWindow(tx, deviceId)) {
    return counts.writes > CARDDAV_LIMITS.guardSetupMaxWrites;
  }
  return true;
}

/**
 * Records one create, edit or delete from a device, then pauses the device when the window
 * holds more than `guardMaxDeletes` deletes or more than `guardMaxWrites` creates and edits.
 * During the device's first `guardSetupWindowHours`, the write limit is `guardSetupMaxWrites`,
 * so a first sync of a large address book finishes without a pause. The delete limit never
 * changes, because a mass delete is the damage the guard exists to stop.
 *
 * The write that crosses the line still commits. The next one is refused by
 * `assertDeviceMayWrite`. The pause and the row share the caller's transaction, so a rolled-back
 * write leaves neither.
 */
async function recordDeviceWrite(
  tx: PrismaClient,
  deviceId: string,
  kind: DeviceWriteKind,
): Promise<void> {
  await tx.carddavDeviceWrite.create({ data: { deviceId, kind } });

  const counts = await countWindow(tx, deviceId);
  if (!(await isOverLimit(tx, deviceId, counts))) {
    return;
  }

  const paused = await tx.carddavDevice.updateMany({
    data: { pausedAt: new Date() },
    where: { id: deviceId, pausedAt: null },
  });
  if (paused.count > 0) {
    logger.warn(
      { deletes: counts.deletes, deviceId, writes: counts.writes },
      "carddav.device_paused",
    );
  }
}

/**
 * Deletes guard rows older than the retention. The step is global, not per user. The rows hold
 * no personal data, and the table stays small because each row lives one day.
 *
 * @returns Rows deleted.
 */
async function pruneDeviceWrites(db: PrismaClient): Promise<number> {
  return db.$executeRaw`
    DELETE FROM carddav_device_writes
    WHERE created_at < now() - make_interval(days => ${DEVICE_WRITE_RETENTION_DAYS})
  `;
}

export type { DeviceWriteKind };
export { assertDeviceMayWrite, DevicePausedError, pruneDeviceWrites, recordDeviceWrite };
