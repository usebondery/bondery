import type { SyncBatch, SyncBootstrapTables } from "@bondery/schemas/sync";
import { getSyncDatabase } from "../db";
import { type MaterializerResult, writeBootstrapTables, writeSyncBatches } from "./apply-rows";

export function applySyncBatches(batches: readonly SyncBatch[]): MaterializerResult {
  return writeSyncBatches(getSyncDatabase(), batches);
}

export function applyBootstrapTables(tables: SyncBootstrapTables): MaterializerResult {
  return writeBootstrapTables(getSyncDatabase(), tables);
}
