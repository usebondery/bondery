import { isVersionBelow } from "@bondery/helpers";
import type { BridgeConnectorStatus, BridgeDeviceListItem } from "@bondery/schemas/bridge";

/** A computer not seen for this long is muted and labeled with the last date. */
const UNSEEN_MS = 7 * 24 * 60 * 60 * 1000;

/** No successful sync for this long turns the summary warning-coloured. */
const SUMMARY_WARNING_MS = 3 * 24 * 60 * 60 * 1000;

type DesktopOs = "macos" | "other" | "windows";

/**
 * Webapp badge. Precedence follows the state table: signed out, then update,
 * then a connector state that needs the user, then a computer not seen for 7 days.
 */
type SyncBadge =
  | "needs_check_in"
  | "needs_sign_in"
  | "none"
  | "not_connected"
  | "not_seen"
  | "paused"
  | "signed_out"
  | "slowed"
  | "stopped"
  | "synced_elsewhere"
  | "syncing"
  | "update_needed"
  | "working";

type SyncSummary =
  | { computer: string; kind: "synced"; startedAt: string; warning: boolean }
  | { kind: "watching"; warning: boolean }
  | null;

function linkedInStatus(device: BridgeDeviceListItem): BridgeConnectorStatus | null {
  return device.connectors.find((connector) => connector.connector === "linkedin")?.status ?? null;
}

function isUnseen(lastSeenAt: string, now: Date): boolean {
  return now.getTime() - new Date(lastSeenAt).getTime() >= UNSEEN_MS;
}

function needsUser(status: BridgeConnectorStatus | null) {
  switch (status) {
    case "auth_required":
      return "needs_sign_in";
    case "check_in":
      return "needs_check_in";
    case "linkedin_not_connected":
      return "not_connected";
    case "paused":
      return "paused";
    case "restricted":
      return "stopped";
    case "synced_elsewhere":
      return "synced_elsewhere";
    case "syncing":
      return "syncing";
    case "throttled":
      return "slowed";
    default:
      return null;
  }
}

function isUpdateNeeded(
  appVersion: string,
  minBridgeVersion: string | null,
  status: BridgeConnectorStatus | null,
): boolean {
  if (status === "update_required") {
    return true;
  }
  if (!minBridgeVersion) {
    return false;
  }
  return isVersionBelow(appVersion, minBridgeVersion);
}

/** Badge for one computer. `minBridgeVersion` is null when the manifest did not load. */
function syncBadge(input: {
  appVersion: string;
  lastSeenAt: string;
  minBridgeVersion: string | null;
  now: Date;
  signedOutAt: string | null;
  status: BridgeConnectorStatus | null;
}): SyncBadge {
  if (input.signedOutAt || input.status === "signed_out") {
    return "signed_out";
  }
  if (isUpdateNeeded(input.appVersion, input.minBridgeVersion, input.status)) {
    return "update_needed";
  }
  const attention = needsUser(input.status);
  if (attention) {
    return attention;
  }
  if (input.status === "stale" || isUnseen(input.lastSeenAt, input.now)) {
    return "not_seen";
  }
  if (input.status === "watching" || input.status === "ok") {
    return "working";
  }
  if (input.status === null) {
    return "not_connected";
  }
  return "none";
}

function summaryWarning(devices: BridgeDeviceListItem[], now: Date): boolean {
  const active = devices.filter((device) => device.signedOutAt === null);
  if (active.some((device) => linkedInStatus(device) === "stale")) {
    return true;
  }
  let newestSuccess: string | null = null;
  for (const device of active) {
    const startedAt = device.lastRun?.startedAt;
    const status = device.lastRun?.status;
    if (!startedAt || (status !== "ok" && status !== "partial")) {
      continue;
    }
    if (!newestSuccess || startedAt > newestSuccess) {
      newestSuccess = startedAt;
    }
  }
  if (!newestSuccess) {
    return false;
  }
  return now.getTime() - new Date(newestSuccess).getTime() >= SUMMARY_WARNING_MS;
}

/** One line for the section. Watching wins until a finished import exists. */
function syncSummary(devices: BridgeDeviceListItem[], now: Date): SyncSummary {
  const active = devices.filter((device) => device.signedOutAt === null);
  if (active.length === 0) {
    return null;
  }
  const warning = summaryWarning(active, now);
  let newest: { computer: string; startedAt: string; status: string } | null = null;
  for (const device of active) {
    if (!device.lastRun) {
      continue;
    }
    if (!newest || device.lastRun.startedAt > newest.startedAt) {
      newest = {
        computer: device.name,
        startedAt: device.lastRun.startedAt,
        status: device.lastRun.status,
      };
    }
  }
  const watching = active.some((device) => linkedInStatus(device) === "watching");
  const finished = newest && (newest.status === "ok" || newest.status === "partial");
  if (watching && !finished) {
    return { kind: "watching", warning };
  }
  if (finished && newest) {
    return { computer: newest.computer, kind: "synced", startedAt: newest.startedAt, warning };
  }
  if (watching) {
    return { kind: "watching", warning };
  }
  return null;
}

const WINDOWS_USER_AGENT = /Windows/iu;
const PHONE_USER_AGENT = /iPhone|iPad|iPod/iu;
const MAC_USER_AGENT = /Mac OS X|Macintosh/iu;
const TRAILING_SLASHES = /\/+$/u;

/** macOS and Windows only. Phones that mention Mac OS X stay `other`. */
function detectDesktopOs(userAgent: string): DesktopOs {
  if (WINDOWS_USER_AGENT.test(userAgent)) {
    return "windows";
  }
  if (PHONE_USER_AGENT.test(userAgent)) {
    return "other";
  }
  if (MAC_USER_AGENT.test(userAgent)) {
    return "macos";
  }
  return "other";
}

/** Hosted Bondery, including beta. Any other origin is a server the user typed. */
function isHostedBonderyOrigin(webappUrl: string): boolean {
  try {
    const { hostname } = new URL(webappUrl);
    return hostname === "usebondery.com" || hostname.endsWith(".usebondery.com");
  } catch {
    return false;
  }
}

function displayServerAddress(webappUrl: string): string {
  return webappUrl.replace(TRAILING_SLASHES, "");
}

function linkedInConnector(device: BridgeDeviceListItem) {
  return device.connectors.find((connector) => connector.connector === "linkedin") ?? null;
}

export type { DesktopOs, SyncBadge, SyncSummary };
export {
  detectDesktopOs,
  displayServerAddress,
  isHostedBonderyOrigin,
  linkedInConnector,
  syncBadge,
  syncSummary,
  UNSEEN_MS,
};
