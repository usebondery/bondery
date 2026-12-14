/**
 * New LinkedIn connections, from the Voyager connections list.
 *
 * `sortType=RECENTLY_ADDED` is mandatory. Without it the list is not ordered by time.
 * Page size is 100. Walk at most 3 pages.
 * `data.*elements` is the order. `included` is an unordered bag: resolve each URN from a map.
 * Treat every URN as opaque. Do not parse it.
 */

import {
  BRIDGE_DISCOVER_CONNECTIONS_MAX,
  type BRIDGE_DISCOVER_STOP_VALUES,
  BRIDGE_RECENT_URN_MAX_LENGTH,
  BRIDGE_RECENT_URNS_MAX,
  LINKEDIN_HANDLE_MAX_LENGTH,
  LINKEDIN_PHOTO_URL_MAX_LENGTH,
} from "@bondery/schemas/bridge/limits";
import type { LinkedInConnectionItem } from "@bondery/schemas/bridge/linkedin";
import { CONTACT_FIELD_MAX_LENGTHS } from "@bondery/schemas/constants";
import type { LinkedInHost } from "#linkedin/scrape/transport/types.js";
import { callVoyager, type VoyagerCallResult } from "#linkedin/voyagerCall.js";

const CONNECTIONS_DECORATION =
  "com.linkedin.voyager.dash.deco.web.mynetwork.ConnectionListWithProfile-16";
/** One day, in milliseconds. The watermark sits this far behind the newest `createdAt`. */
const ONE_DAY_MS = 86_400_000;
/** The brief caps a scan at 3 pages. */
const MAX_DISCOVERY_PAGES = 3;
const PAGE_SIZE = 100;
/** Minimum gap between Voyager requests. */
const PAGE_GAP_MS = 900;
const PHOTO_NEST_KEYS = [
  "vectorImage",
  "displayImageReference",
  "displayImageReferenceResolutionResult",
  "image",
] as const;
const MAX_PHOTO_DEPTH = 4;

type ScanStatus = "auth_required" | "network" | "ok" | "throttled" | "timeout" | "unknown";
type DiscoverStop = (typeof BRIDGE_DISCOVER_STOP_VALUES)[number];

interface DiscoverConnectionsResult {
  connections: LinkedInConnectionItem[];
  /** Empty when `status` is `ok`. */
  detail: string;
  recentUrns: string[];
  status: ScanStatus;
  stopReason: DiscoverStop;
  watermarkMs: number | null;
}

interface DiscoverOptions {
  recentUrns: readonly string[];
  watermarkMs: number | null;
}

interface SeenConnection {
  createdAt: number;
  firstName: string;
  handle: string | null;
  headline: string | null;
  lastName: string;
  photoUrl: string | null;
  urn: string;
}

interface Cursor {
  recentUrns: string[];
  watermarkMs: number | null;
}

function recordOf(value: unknown): Record<string, unknown> | null {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function clip(value: string, max: number): string {
  return value.length <= max ? value : value.slice(0, max);
}

function handleOf(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const handle = value.trim().normalize("NFC");
  if (handle.length === 0 || handle.length > LINKEDIN_HANDLE_MAX_LENGTH) {
    return null;
  }
  return handle;
}

function plainText(value: unknown, max: number): string | null {
  const text = typeof value === "string" ? value : recordOf(value)?.["text"];
  if (typeof text !== "string") {
    return null;
  }
  const trimmed = text.trim().normalize("NFC");
  if (trimmed.length === 0) {
    return null;
  }
  return clip(trimmed, max);
}

function httpUrl(value: string): string | null {
  if (value.length === 0 || value.length > LINKEDIN_PHOTO_URL_MAX_LENGTH) {
    return null;
  }
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }
    return value;
  } catch {
    return null;
  }
}

function vectorUrl(value: unknown, depth: number): string | null {
  if (depth > MAX_PHOTO_DEPTH) {
    return null;
  }
  const record = recordOf(value);
  if (!record) {
    return null;
  }
  for (const key of PHOTO_NEST_KEYS) {
    const nested = record[key];
    if (nested && nested !== value) {
      const found = vectorUrl(nested, depth + 1);
      if (found) {
        return found;
      }
    }
  }
  const rootUrl = record["rootUrl"];
  const artifacts = record["artifacts"];
  if (typeof rootUrl !== "string" || !Array.isArray(artifacts)) {
    return null;
  }
  let best: string | null = null;
  let bestWidth = -1;
  for (const artifact of artifacts) {
    const row = recordOf(artifact);
    if (!row) {
      continue;
    }
    const segment = row["fileIdentifyingUrlPathSegment"];
    if (typeof segment !== "string") {
      continue;
    }
    const width = row["width"];
    const size = typeof width === "number" ? width : 0;
    const url = httpUrl(`${rootUrl}${segment}`);
    if (url && size >= bestWidth) {
      bestWidth = size;
      best = url;
    }
  }
  return best;
}

function photoUrlOf(profile: Record<string, unknown>): string | null {
  return vectorUrl(profile["profilePicture"], 0) ?? vectorUrl(profile["picture"], 0);
}

/** `count`, `decorationId`, `q`, `sortType` and `start`. `sortType` has no other value. */
function connectionsPath(start: number): string {
  const query = new URLSearchParams({
    count: String(PAGE_SIZE),
    decorationId: CONNECTIONS_DECORATION,
    q: "search",
    sortType: "RECENTLY_ADDED",
    start: String(start),
  });
  return `/voyager/api/relationships/dash/connections?${query.toString()}`;
}

function entityMap(included: unknown): Map<string, Record<string, unknown>> {
  const map = new Map<string, Record<string, unknown>>();
  if (!Array.isArray(included)) {
    return map;
  }
  for (const item of included) {
    const record = recordOf(item);
    const urn = record?.["entityUrn"];
    if (record && typeof urn === "string" && urn.length > 0) {
      map.set(urn, record);
    }
  }
  return map;
}

function seenFrom(
  urn: string,
  connection: Record<string, unknown>,
  entities: Map<string, Record<string, unknown>>,
): SeenConnection | null {
  const createdAt = connection["createdAt"];
  if (typeof createdAt !== "number" || !Number.isFinite(createdAt)) {
    return null;
  }
  const profileRef = connection["*connectedMemberResolutionResult"];
  const profile = typeof profileRef === "string" ? (entities.get(profileRef) ?? null) : null;
  return {
    createdAt,
    firstName: plainText(profile?.["firstName"], CONTACT_FIELD_MAX_LENGTHS.firstName) ?? "",
    handle: profile ? handleOf(profile["publicIdentifier"]) : null,
    headline: profile ? plainText(profile["headline"], CONTACT_FIELD_MAX_LENGTHS.headline) : null,
    lastName: plainText(profile?.["lastName"], CONTACT_FIELD_MAX_LENGTHS.lastName) ?? "",
    photoUrl: profile ? photoUrlOf(profile) : null,
    urn,
  };
}

/**
 * Resolves `data.*elements` in list order.
 * Builds the entity map from `included` and does not walk `included` for order.
 */
function resolveElements(body: unknown): SeenConnection[] {
  const root = recordOf(body);
  const data = recordOf(root?.["data"]);
  const elements = data?.["*elements"];
  const entities = entityMap(root?.["included"]);
  if (!Array.isArray(elements)) {
    return [];
  }
  const rows: SeenConnection[] = [];
  for (const element of elements) {
    if (typeof element !== "string") {
      continue;
    }
    const connection = entities.get(element);
    if (!connection) {
      continue;
    }
    const row = seenFrom(element, connection, entities);
    if (row) {
      rows.push(row);
    }
  }
  return rows;
}

function candidateOf(row: SeenConnection): LinkedInConnectionItem | null {
  if (row.handle === null) {
    return null;
  }
  return {
    connectedAt: new Date(row.createdAt).toISOString(),
    firstName: row.firstName,
    handle: row.handle,
    headline: row.headline,
    lastName: row.lastName,
    photoUrl: row.photoUrl,
  };
}

function storeUrn(urns: string[], urn: string): void {
  if (urn.length === 0 || urn.length > BRIDGE_RECENT_URN_MAX_LENGTH) {
    return;
  }
  if (urns.length >= BRIDGE_RECENT_URNS_MAX) {
    return;
  }
  urns.push(urn);
}

function nextCursor(
  seen: readonly SeenConnection[],
  previous: number | null,
  previousUrns: readonly string[],
): Cursor {
  if (seen.length === 0) {
    const recentUrns: string[] = [];
    for (const urn of previousUrns) {
      storeUrn(recentUrns, urn);
    }
    return { recentUrns, watermarkMs: previous };
  }
  let newest = seen[0]?.createdAt ?? 0;
  for (const row of seen) {
    if (row.createdAt > newest) {
      newest = row.createdAt;
    }
  }
  const fromNewest = Math.max(0, Math.trunc(newest - ONE_DAY_MS));
  const watermarkMs = previous === null ? fromNewest : Math.max(previous, fromNewest);
  const recentUrns: string[] = [];
  for (const row of seen) {
    if (row.createdAt > watermarkMs) {
      storeUrn(recentUrns, row.urn);
    }
  }
  return { recentUrns, watermarkMs };
}

/** URNs created after the watermark, plus that watermark. Same rule as a discover scan. */
function baselineCursor(rows: readonly SeenConnection[]): Cursor {
  return nextCursor(rows, null, []);
}

function failureDetail(response: Exclude<VoyagerCallResult, { kind: "ok" }>): {
  detail: string;
  status: ScanStatus;
} {
  if (response.kind === "throttled") {
    return { detail: `LinkedIn answered ${response.status}.`, status: "throttled" };
  }
  if (response.kind === "auth_required") {
    return { detail: "LinkedIn redirected the request to a login wall.", status: "auth_required" };
  }
  return { detail: response.message, status: response.kind };
}

function haltStop(status: ScanStatus): DiscoverStop {
  if (status === "throttled" || status === "auth_required") {
    return status;
  }
  return "end_of_list";
}

function halted(
  options: DiscoverOptions,
  connections: LinkedInConnectionItem[],
  response: Exclude<VoyagerCallResult, { kind: "ok" }>,
): DiscoverConnectionsResult {
  const failure = failureDetail(response);
  const recentUrns: string[] = [];
  for (const urn of options.recentUrns) {
    storeUrn(recentUrns, urn);
  }
  return {
    connections,
    detail: failure.detail,
    recentUrns,
    status: failure.status,
    stopReason: haltStop(failure.status),
    watermarkMs: options.watermarkMs,
  };
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Reads new connections.
 * A `createdAt` at or below the watermark stops the scan, unless that URN is in `recentUrns`.
 * A null watermark is a cold scan: import nothing, and still set the watermark.
 * 429, 999 and a login-wall redirect stop the scan and keep earlier pages.
 */
async function discoverConnections(
  host: LinkedInHost,
  options: DiscoverOptions,
): Promise<DiscoverConnectionsResult> {
  const recent = new Set(options.recentUrns);
  const connections: LinkedInConnectionItem[] = [];
  const seen: SeenConnection[] = [];
  const seenUrns = new Set<string>();
  let stopReason: DiscoverStop = "end_of_list";
  const collect = options.watermarkMs !== null;

  for (let page = 0; page < MAX_DISCOVERY_PAGES; page += 1) {
    if (page > 0) {
      await wait(PAGE_GAP_MS);
    }
    const response = await callVoyager(host, connectionsPath(page * PAGE_SIZE));
    if (response.kind !== "ok") {
      return halted(options, connections, response);
    }
    const ordered = resolveElements(response.body);
    let hitWatermark = false;
    for (const row of ordered) {
      if (seenUrns.has(row.urn)) {
        continue;
      }
      seenUrns.add(row.urn);
      seen.push(row);
      if (options.watermarkMs !== null && row.createdAt <= options.watermarkMs) {
        if (recent.has(row.urn)) {
          continue;
        }
        hitWatermark = true;
        break;
      }
      if (recent.has(row.urn) || !collect) {
        continue;
      }
      const candidate = candidateOf(row);
      if (!candidate) {
        continue;
      }
      connections.push(candidate);
      if (connections.length >= BRIDGE_DISCOVER_CONNECTIONS_MAX) {
        stopReason = "page_cap";
        break;
      }
    }
    if (hitWatermark) {
      stopReason = "watermark";
      break;
    }
    if (stopReason === "page_cap") {
      break;
    }
    if (ordered.length < PAGE_SIZE) {
      stopReason = "end_of_list";
      break;
    }
    if (page === MAX_DISCOVERY_PAGES - 1) {
      stopReason = "page_cap";
    }
  }

  const cursor = nextCursor(seen, options.watermarkMs, options.recentUrns);
  return {
    connections,
    detail: "",
    recentUrns: cursor.recentUrns,
    status: "ok",
    stopReason,
    watermarkMs: cursor.watermarkMs,
  };
}

/** One connections request. Sets the watermark and stores URNs created after it. */
async function readBaseline(host: LinkedInHost): Promise<DiscoverConnectionsResult> {
  const response = await callVoyager(host, connectionsPath(0));
  if (response.kind !== "ok") {
    const failure = failureDetail(response);
    return {
      connections: [],
      detail: failure.detail,
      recentUrns: [],
      status: failure.status,
      stopReason: haltStop(failure.status),
      watermarkMs: null,
    };
  }
  const cursor = baselineCursor(resolveElements(response.body));
  return {
    connections: [],
    detail: "",
    recentUrns: cursor.recentUrns,
    status: "ok",
    stopReason: "end_of_list",
    watermarkMs: cursor.watermarkMs,
  };
}

export type { DiscoverConnectionsResult, DiscoverOptions };
export { discoverConnections, readBaseline };
