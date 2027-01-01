import {
  SYNC_TABLE_KEYS,
  type SyncBatch,
  type SyncBootstrapTables,
  type SyncTableKey,
} from "@bondery/schemas/sync";
import type { SQLiteDatabase } from "expo-sqlite";
import { collectAppliedSyncTables } from "./applied-tables";
import { applyPeopleShapeOp } from "./people";
import type { ShapeRowMessage } from "./read-row";
import { parseBootstrapTables, parseSyncBatches, type SyncRowWrite } from "./row-schemas";
import {
  applyGroupsShapeOp,
  applyPeopleAddressesShapeOp,
  applyPeopleEmailsShapeOp,
  applyPeopleGroupsShapeOp,
  applyPeopleImportantDatesShapeOp,
  applyPeoplePhonesShapeOp,
  applyPeopleSocialsShapeOp,
  applyPeopleTagsShapeOp,
  applyTagsShapeOp,
} from "./tables";

const MATERIALIZERS: Record<SyncTableKey, (db: SQLiteDatabase, message: ShapeRowMessage) => void> =
  {
    groups: applyGroupsShapeOp,
    people: applyPeopleShapeOp,
    people_addresses: applyPeopleAddressesShapeOp,
    people_emails: applyPeopleEmailsShapeOp,
    people_groups: applyPeopleGroupsShapeOp,
    people_important_dates: applyPeopleImportantDatesShapeOp,
    people_phones: applyPeoplePhonesShapeOp,
    people_socials: applyPeopleSocialsShapeOp,
    people_tags: applyPeopleTagsShapeOp,
    tags: applyTagsShapeOp,
  };

type MaterializerResult = {
  hadChanges: boolean;
  tables: SyncTableKey[];
};

function writeRows(db: SQLiteDatabase, rows: readonly SyncRowWrite[]): void {
  db.withTransactionSync(() => {
    for (const { message, table } of rows) {
      MATERIALIZERS[table](db, message);
    }
  });
}

/** Writes a pull. One bad row in any batch throws before the first write. */
function writeSyncBatches(db: SQLiteDatabase, batches: readonly SyncBatch[]): MaterializerResult {
  const parsed = parseSyncBatches(batches);
  for (const rows of parsed) {
    writeRows(db, rows);
  }
  return {
    hadChanges: parsed.some((rows) => rows.length > 0),
    tables: collectAppliedSyncTables(batches),
  };
}

/** Writes a bootstrap. One bad row in any table throws before the first write. */
function writeBootstrapTables(db: SQLiteDatabase, tables: SyncBootstrapTables): MaterializerResult {
  const rows = parseBootstrapTables(tables);
  writeRows(db, rows);
  return { hadChanges: rows.length > 0, tables: [...SYNC_TABLE_KEYS] };
}

export type { MaterializerResult };
export { writeBootstrapTables, writeSyncBatches };
