/**
 * Run-item ledger.
 * Item rows and the run counters commit in one transaction.
 * Callers finish network work before they call `recordItems`.
 */

import { type Prisma, prisma } from "@bondery/db";
import { BRIDGE_ENRICHMENTS_PER_RUN } from "@bondery/schemas/bridge";
import { conflict, notFound, unprocessable } from "../platform/errors/http-errors.js";

const BRIDGE_CONNECTIONS_PER_RUN = 200;
const BRIDGE_ENRICHMENTS_PER_DAY = 70;
const BRIDGE_ENRICHMENT_WINDOW_MS = 24 * 60 * 60 * 1000;

type BridgeRunItemKind = "connection" | "enrichment";

type BridgeRunItemOutcome = "created" | "enriched" | "existed" | "failed";

type BridgeRunItemDraft = {
  handle: string;
  outcome: BridgeRunItemOutcome;
  personId: string | null;
};

type BridgeRunIngestContext = {
  /** Handle for one enrichment. A connection batch leaves this null. */
  handle: string | null;
  recordItems: (items: BridgeRunItemDraft[]) => Promise<void>;
};

type RunContextInput = {
  deviceId: string;
  handle?: string;
  kind: BridgeRunItemKind;
  runId: string;
  userId: string;
};

function rejectRunLimit(): never {
  throw unprocessable("This run has reached its limit", "bridge_run_limit_reached");
}

/**
 * New items this run still accepts, never below zero.
 * Enrichments also count against the user's 24 hour cap, over every run and computer.
 */
async function bridgeRunRoom(
  db: Pick<Prisma.TransactionClient, "bridgeRunItem">,
  input: { kind: BridgeRunItemKind; runId: string; userId: string },
): Promise<number> {
  const cap = input.kind === "connection" ? BRIDGE_CONNECTIONS_PER_RUN : BRIDGE_ENRICHMENTS_PER_RUN;
  const used = await db.bridgeRunItem.count({ where: { kind: input.kind, runId: input.runId } });
  const roomInRun = Math.max(0, cap - used);
  if (input.kind !== "enrichment") {
    return roomInRun;
  }
  const since = new Date(Date.now() - BRIDGE_ENRICHMENT_WINDOW_MS);
  const usedToday = await db.bridgeRunItem.count({
    where: { createdAt: { gte: since }, kind: "enrichment", run: { userId: input.userId } },
  });
  return Math.max(0, Math.min(roomInRun, BRIDGE_ENRICHMENTS_PER_DAY - usedToday));
}

function countInserted(
  kind: BridgeRunItemKind,
  inserted: Array<{ outcome: string }>,
): { discovered: number; enriched: number; failed: number; imported: number } {
  let discovered = 0;
  let imported = 0;
  let enriched = 0;
  let failed = 0;
  for (const item of inserted) {
    if (item.outcome === "failed") {
      failed += 1;
    }
    if (kind === "connection") {
      discovered += 1;
      if (item.outcome === "created" || item.outcome === "existed") {
        imported += 1;
      }
    }
    if (item.outcome === "enriched") {
      enriched += 1;
    }
  }
  return { discovered, enriched, failed, imported };
}

function createBridgeRunIngestContext(input: RunContextInput): BridgeRunIngestContext {
  return {
    handle: input.handle ?? null,
    async recordItems(items) {
      if (items.length === 0) {
        return;
      }
      await prisma.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT id FROM bridge_runs
          WHERE id = ${input.runId}::uuid
            AND user_id = ${input.userId}::uuid
            AND device_id = ${input.deviceId}::uuid
          FOR UPDATE
        `;
        if (locked.length === 0) {
          throw notFound("Sync run not found", "bridge_run_not_found");
        }

        const run = await tx.bridgeRun.findFirst({
          select: { status: true },
          where: { deviceId: input.deviceId, id: input.runId, userId: input.userId },
        });
        if (!run) {
          throw notFound("Sync run not found", "bridge_run_not_found");
        }
        if (run.status !== "running") {
          throw conflict("This sync run is already closed", "bridge_run_not_running");
        }

        const handles = items.map((item) => item.handle);
        const existing = await tx.bridgeRunItem.findMany({
          select: { handle: true },
          where: { handle: { in: handles }, kind: input.kind, runId: input.runId },
        });
        const seen = new Set(existing.map((row) => row.handle));
        const fresh = items.filter((item) => !seen.has(item.handle));
        if (fresh.length === 0) {
          return;
        }

        if (fresh.length > (await bridgeRunRoom(tx, input))) {
          rejectRunLimit();
        }

        const inserted = await tx.bridgeRunItem.createManyAndReturn({
          data: fresh.map((item) => ({
            handle: item.handle,
            kind: input.kind,
            outcome: item.outcome,
            personId: item.personId,
            runId: input.runId,
          })),
          skipDuplicates: true,
        });
        if (inserted.length === 0) {
          return;
        }

        const counts = countInserted(input.kind, inserted);
        await tx.bridgeRun.update({
          data: {
            discovered: { increment: counts.discovered },
            enriched: { increment: counts.enriched },
            failed: { increment: counts.failed },
            imported: { increment: counts.imported },
          },
          where: { id: input.runId },
        });
      });
    },
  };
}

export type { BridgeRunIngestContext, BridgeRunItemDraft, BridgeRunItemKind, BridgeRunItemOutcome };
export { bridgeRunRoom, createBridgeRunIngestContext, rejectRunLimit };
