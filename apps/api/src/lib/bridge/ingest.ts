/**
 * Write LinkedIn connections and one enrichment into an open run.
 * A repeated handle on the same run is a no-op.
 * Photo download stays in `enrichContact`, outside the run-item transaction.
 */

import { prisma } from "@bondery/db";
import { canonicalSocialHandle } from "@bondery/helpers/socials";
import type {
  BridgeRunListItem,
  LinkedInConnectionItem,
  LinkedInEnrichment,
} from "@bondery/schemas/bridge";
import type { DomainContext } from "../../domains/_shared/context.js";
import { enrichContact } from "../../domains/contacts/enrichment/enrich.js";
import { commitLinkedInImport } from "../../domains/import/linkedin.js";
import { conflict, notFound, unprocessable } from "../platform/errors/http-errors.js";
import {
  BRIDGE_CONNECTIONS_PER_RUN,
  BRIDGE_ENRICHMENT_WINDOW_MS,
  BRIDGE_ENRICHMENTS_PER_DAY,
  BRIDGE_ENRICHMENTS_PER_RUN,
  type BridgeRunItemKind,
  createBridgeRunIngestContext,
} from "./run-context.js";
import { toBridgeRunListItem } from "./runs.js";

type OpenRunInput = {
  deviceId: string;
  runId: string;
  userId: string;
};

function canonicalHandle(value: string): string {
  return canonicalSocialHandle("linkedin", value) ?? "";
}

async function requireOpenRun(input: OpenRunInput) {
  const run = await prisma.bridgeRun.findFirst({
    where: { deviceId: input.deviceId, id: input.runId, userId: input.userId },
  });
  if (!run) {
    throw notFound("Sync run not found", "bridge_run_not_found");
  }
  if (run.status !== "running") {
    throw conflict("This sync run is already closed", "bridge_run_not_running");
  }
  return run;
}

async function loadRun(input: OpenRunInput): Promise<BridgeRunListItem> {
  const run = await prisma.bridgeRun.findFirst({
    where: { deviceId: input.deviceId, id: input.runId, userId: input.userId },
  });
  if (!run) {
    throw notFound("Sync run not found", "bridge_run_not_found");
  }
  return toBridgeRunListItem(run);
}

async function freshHandles(
  runId: string,
  kind: BridgeRunItemKind,
  handles: string[],
): Promise<string[]> {
  if (handles.length === 0) {
    return [];
  }
  const existing = await prisma.bridgeRunItem.findMany({
    select: { handle: true },
    where: { handle: { in: handles }, kind, runId },
  });
  const seen = new Set(existing.map((row) => row.handle));
  return handles.filter((handle) => !seen.has(handle));
}

async function assertRoom(input: {
  freshCount: number;
  kind: BridgeRunItemKind;
  runId: string;
  userId: string;
}): Promise<void> {
  if (input.freshCount === 0) {
    return;
  }
  const cap = input.kind === "connection" ? BRIDGE_CONNECTIONS_PER_RUN : BRIDGE_ENRICHMENTS_PER_RUN;
  const used = await prisma.bridgeRunItem.count({
    where: { kind: input.kind, runId: input.runId },
  });
  if (used + input.freshCount > cap) {
    throw unprocessable("This run has reached its limit", "bridge_run_limit_reached");
  }
  if (input.kind !== "enrichment") {
    return;
  }
  const since = new Date(Date.now() - BRIDGE_ENRICHMENT_WINDOW_MS);
  const usedToday = await prisma.bridgeRunItem.count({
    where: {
      createdAt: { gte: since },
      kind: "enrichment",
      run: { userId: input.userId },
    },
  });
  if (usedToday + input.freshCount > BRIDGE_ENRICHMENTS_PER_DAY) {
    throw unprocessable("This run has reached its limit", "bridge_run_limit_reached");
  }
}

function dedupedConnections(
  connections: LinkedInConnectionItem[],
): Array<LinkedInConnectionItem & { handle: string }> {
  const byHandle = new Map<string, LinkedInConnectionItem & { handle: string }>();
  for (const connection of connections) {
    const handle = canonicalHandle(connection.handle);
    if (handle && !byHandle.has(handle)) {
      byHandle.set(handle, { ...connection, handle });
    }
  }
  return [...byHandle.values()];
}

/** Import new connections for this run. A repeated batch does not change rows or counts. */
export async function ingestBridgeConnections(input: {
  connections: LinkedInConnectionItem[];
  ctx: DomainContext;
  deviceId: string;
  runId: string;
  userId: string;
}): Promise<{ run: BridgeRunListItem }> {
  const scope = { deviceId: input.deviceId, runId: input.runId, userId: input.userId };
  await requireOpenRun(scope);
  const batch = dedupedConnections(input.connections);
  const fresh = await freshHandles(
    input.runId,
    "connection",
    batch.map((item) => item.handle),
  );
  await assertRoom({
    freshCount: fresh.length,
    kind: "connection",
    runId: input.runId,
    userId: input.userId,
  });
  if (fresh.length > 0) {
    const freshSet = new Set(fresh);
    const contacts = batch
      .filter((item) => freshSet.has(item.handle))
      .map((item) => ({
        company: null,
        connectedAt: item.connectedAt,
        firstName: item.firstName,
        isValid: true,
        lastName: item.lastName,
        linkedinUsername: item.handle,
        position: item.headline,
      }));
    await commitLinkedInImport(
      input.ctx,
      contacts,
      createBridgeRunIngestContext({ ...scope, kind: "connection" }),
    );
  }
  return { run: await loadRun(scope) };
}

/** Enrich one LinkedIn profile that this user already imported. */
export async function ingestBridgeEnrichment(input: {
  ctx: DomainContext;
  deviceId: string;
  enrichment: LinkedInEnrichment;
  handle: string;
  runId: string;
  userId: string;
}): Promise<{ run: BridgeRunListItem }> {
  const scope = { deviceId: input.deviceId, runId: input.runId, userId: input.userId };
  await requireOpenRun(scope);
  const handle = canonicalHandle(input.handle);
  if (!handle) {
    throw notFound("Contact not found", "contact_not_found");
  }
  const fresh = await freshHandles(input.runId, "enrichment", [handle]);
  await assertRoom({
    freshCount: fresh.length,
    kind: "enrichment",
    runId: input.runId,
    userId: input.userId,
  });
  if (fresh.length === 1) {
    const social = await prisma.peopleSocial.findFirst({
      select: { personId: true },
      where: { handle, platform: "linkedin", userId: input.userId },
    });
    if (!social?.personId) {
      throw notFound("Contact not found", "contact_not_found");
    }
    await enrichContact(
      input.ctx,
      social.personId,
      input.enrichment,
      createBridgeRunIngestContext({ ...scope, handle, kind: "enrichment" }),
    );
  }
  return { run: await loadRun(scope) };
}
