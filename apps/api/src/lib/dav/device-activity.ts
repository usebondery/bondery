import { prisma } from "@bondery/db";
import { deriveClientFamily } from "./client-family.js";

const USER_AGENT_MAX_LENGTH = 255;

type DeviceActivityLogger = { warn: (bindings: object, message: string) => void };

/**
 * Marks the device as seen. One conditional UPDATE writes at most once a minute per device, so a
 * client that polls fast does not turn each request into a row write. The same statement stores
 * the client family the first time, and keeps the User-Agent current on each write.
 *
 * Bookkeeping never fails a request: an error is logged and dropped.
 */
async function recordDeviceSeen(
  device: { id: string; userId: string },
  userAgent: string | undefined,
  log: DeviceActivityLogger,
): Promise<void> {
  const family = deriveClientFamily(userAgent);
  const storedAgent = userAgent?.slice(0, USER_AGENT_MAX_LENGTH) ?? null;
  try {
    await prisma.$executeRaw`
      UPDATE carddav_devices
      SET last_seen_at = now(),
          client_family = COALESCE(client_family, ${family}),
          user_agent = ${storedAgent}
      WHERE id = ${device.id}::uuid
        AND user_id = ${device.userId}::uuid
        AND (
          last_seen_at IS NULL
          OR last_seen_at < now() - interval '1 minute'
          OR client_family IS NULL
        )
    `;
  } catch (error) {
    log.warn({ deviceId: device.id, err: error }, "carddav: could not record device activity");
  }
}

/**
 * Marks that the device received the current address book (a Depth 1 listing or a multiget
 * answer). Same one-minute throttle as `recordDeviceSeen`.
 */
async function recordDeviceSynced(
  device: { id: string; userId: string },
  log: DeviceActivityLogger,
): Promise<void> {
  try {
    await prisma.$executeRaw`
      UPDATE carddav_devices
      SET last_synced_at = now()
      WHERE id = ${device.id}::uuid
        AND user_id = ${device.userId}::uuid
        AND (last_synced_at IS NULL OR last_synced_at < now() - interval '1 minute')
    `;
  } catch (error) {
    log.warn({ deviceId: device.id, err: error }, "carddav: could not record device sync");
  }
}

export { recordDeviceSeen, recordDeviceSynced };
