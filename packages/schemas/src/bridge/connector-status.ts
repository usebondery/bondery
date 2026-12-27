import { z } from "zod";

/**
 * User-facing connector state. One value per row of the UX state table.
 * Labels from that table are snake_case here.
 * `auth-required / challenge` is one row, `auth_required`.
 * `check-in (30 days)` is `check_in`. `watching (after cold run)` is `watching`.
 * `stale (3 days, no success)` is `stale`.
 */
const BRIDGE_CONNECTOR_STATUS_VALUES = [
  "auth_required",
  "check_in",
  "linkedin_not_connected",
  "offline",
  "ok",
  "paused",
  "restricted",
  "server_unreachable",
  "signed_out",
  "stale",
  "synced_elsewhere",
  "syncing",
  "throttled",
  "unsupported_server",
  "update_required",
  "watching",
] as const;

type BridgeConnectorStatus = (typeof BRIDGE_CONNECTOR_STATUS_VALUES)[number];

const bridgeConnectorStatusSchema = z
  .enum(BRIDGE_CONNECTOR_STATUS_VALUES)
  .describe("User-facing sync state for one connector");

export type { BridgeConnectorStatus };
export { bridgeConnectorStatusSchema };
