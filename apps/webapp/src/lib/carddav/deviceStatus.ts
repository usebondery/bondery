import type { CarddavDevice } from "@bondery/schemas";

/** A device that has not synced for this long is probably signed out or off. */
const STALE_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

/** The longest the setup flow waits for the first sync. */
const FIRST_SYNC_WAIT_MS = 10 * 60 * 1000;

/** How often the setup flow asks the API for the first sync. */
const FIRST_SYNC_POLL_MS = 5000;

type DeviceSyncState = "waiting" | "synced" | "stale";

/**
 * `waiting` before the first sync, `stale` after 7 days without one, `synced` otherwise.
 * A device that never synced is not stale: the setup may still be in progress.
 */
function getDeviceSyncState(
  lastSyncedAt: string | null,
  now: number = Date.now(),
): DeviceSyncState {
  if (!lastSyncedAt) {
    return "waiting";
  }
  return now - new Date(lastSyncedAt).getTime() > STALE_AFTER_MS ? "stale" : "synced";
}

type ClientFamilyKind = "apple" | "android" | "thunderbird" | "other" | "unknown";

/** Maps the stored User-Agent family to the icon kind. The API stores these exact names. */
function getClientFamilyKind(clientFamily: string | null): ClientFamilyKind {
  switch (clientFamily) {
    case null:
      return "unknown";
    case "dataaccessd":
    case "AddressBookCore":
      return "apple";
    case "DAVx5":
      return "android";
    case "Thunderbird":
      return "thunderbird";
    default:
      return "other";
  }
}

/**
 * True once the device has a sync newer than `baseline`.
 * A new device has no baseline. A rotated device has its last sync from before the rotate.
 */
function hasSyncedSince(device: CarddavDevice | undefined, baseline: string | null): boolean {
  if (!device?.lastSyncedAt) {
    return false;
  }
  return baseline === null || new Date(device.lastSyncedAt) > new Date(baseline);
}

export {
  type ClientFamilyKind,
  type DeviceSyncState,
  FIRST_SYNC_POLL_MS,
  FIRST_SYNC_WAIT_MS,
  getClientFamilyKind,
  getDeviceSyncState,
  hasSyncedSince,
  STALE_AFTER_MS,
};
