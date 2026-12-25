/**
 * Write LinkedIn connections and enrichments into an open run, and list who to enrich next.
 * A repeated handle on the same run is a no-op.
 * Photo download stays in `enrichContact`, outside the run-item transaction.
 */

import { prisma } from "@bondery/db";
import { canonicalSocialHandle } from "@bondery/helpers/socials";
import type {
  BridgeEnrichmentCandidatesResponse,
  BridgeRunListItem,
  LinkedInConnectionItem,
  LinkedInEnrichment,
} from "@bondery/schemas/bridge";
import type { DomainContext } from "../../domains/_shared/context.js";
import { enrichContact } from "../../domains/contacts/enrichment/enrich.js";
import { commitLinkedInImport } from "../../domains/import/linkedin.js";
import { conflict, notFound } from "../platform/errors/http-errors.js";
import { listEnrichmentCandidates } from "./enrichment-candidates.js";
import {
  type BridgeRunItemKind,
  bridgeRunRoom,
  createBridgeRunIngestContext,
  rejectRunLimit,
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
  if (input.freshCount > 0 && input.freshCount > (await bridgeRunRoom(prisma, input))) {
    rejectRunLimit();
  }
}

/**
 * Find the person to enrich for this handle.
 * Returns null when this run already holds the handle, so a repeat changes nothing.
 */
async function enrichmentTarget(
  scope: OpenRunInput,
  rawHandle: string,
): Promise<{ handle: string; personId: string } | null> {
  await requireOpenRun(scope);
  const handle = canonicalHandle(rawHandle);
  if (!handle) {
    throw notFound("Contact not found", "contact_not_found");
  }
  const fresh = await freshHandles(scope.runId, "enrichment", [handle]);
  if (fresh.length === 0) {
    return null;
  }
  await assertRoom({
    freshCount: fresh.length,
    kind: "enrichment",
    runId: scope.runId,
    userId: scope.userId,
  });
  const social = await prisma.peopleSocial.findFirst({
    select: { personId: true },
    where: { handle, platform: "linkedin", userId: scope.userId },
  });
  if (!social) {
    throw notFound("Contact not found", "contact_not_found");
  }
  return { handle, personId: social.personId };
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

/** Enrich one person this user already has. */
export async function ingestBridgeEnrichment(input: {
  ctx: DomainContext;
  deviceId: string;
  enrichment: LinkedInEnrichment;
  handle: string;
  runId: string;
  userId: string;
}): Promise<{ run: BridgeRunListItem }> {
  const scope = { deviceId: input.deviceId, runId: input.runId, userId: input.userId };
  const target = await enrichmentTarget(scope, input.handle);
  if (target) {
    await enrichContact(
      input.ctx,
      target.personId,
      input.enrichment,
      createBridgeRunIngestContext({ ...scope, handle: target.handle, kind: "enrichment" }),
    );
  }
  return { run: await loadRun(scope) };
}

/** Record that the Bridge could not read one profile. It counts against both caps. */
export async function recordBridgeEnrichmentFailure(
  input: OpenRunInput & { handle: string },
): Promise<{ run: BridgeRunListItem }> {
  const scope = { deviceId: input.deviceId, runId: input.runId, userId: input.userId };
  const target = await enrichmentTarget(scope, input.handle);
  if (target) {
    await createBridgeRunIngestContext({ ...scope, kind: "enrichment" }).recordItems([
      { handle: target.handle, outcome: "failed", personId: target.personId },
    ]);
  }
  return { run: await loadRun(scope) };
}

/** Handles this run may still enrich. No room left gives an empty list. */
export async function listBridgeEnrichmentCandidates(
  scope: OpenRunInput,
): Promise<BridgeEnrichmentCandidatesResponse> {
  await requireOpenRun(scope);
  const limit = await bridgeRunRoom(prisma, {
    kind: "enrichment",
    runId: scope.runId,
    userId: scope.userId,
  });
  return { handles: await listEnrichmentCandidates({ limit, userId: scope.userId }) };
}
