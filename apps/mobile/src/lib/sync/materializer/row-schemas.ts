import { parseBoundary } from "@bondery/helpers/boundary";
import type {
  SyncBatch,
  SyncBootstrapTables,
  SyncChange,
  SyncTableKey,
} from "@bondery/schemas/sync";
import { SYNC_TABLE_KEYS } from "@bondery/schemas/sync";
import { z } from "zod";
import type { ShapeRowMessage } from "./read-row";

/** The sync protocol publishes a row as an open record, so its columns are checked here. */
const requiredText = z.string().min(1);

/**
 * The columns that a row must have. They are the columns that the local table needs and for which
 * no default is correct. A row without one of them would overwrite good data with an empty value.
 *
 * Other columns stay unchecked. A newer API can add a column, and an installed app must accept it.
 */
const ROW_SCHEMAS: Record<SyncTableKey, z.ZodType<Record<string, unknown> & { id: string }>> = {
  groups: z.looseObject({ id: requiredText, label: z.string(), user_id: requiredText }),
  people: z.looseObject({ first_name: z.string(), id: requiredText, user_id: requiredText }),
  people_addresses: z.looseObject({
    id: requiredText,
    person_id: requiredText,
    type: z.string(),
    user_id: requiredText,
    value: z.string(),
  }),
  people_emails: z.looseObject({
    id: requiredText,
    person_id: requiredText,
    type: z.string(),
    user_id: requiredText,
    value: z.string(),
  }),
  people_groups: z.looseObject({
    group_id: requiredText,
    id: requiredText,
    person_id: requiredText,
    user_id: requiredText,
  }),
  people_important_dates: z.looseObject({
    date: z.string(),
    id: requiredText,
    person_id: requiredText,
    type: z.string(),
    user_id: requiredText,
  }),
  people_phones: z.looseObject({
    id: requiredText,
    person_id: requiredText,
    type: z.string(),
    user_id: requiredText,
    value: z.string(),
  }),
  people_socials: z.looseObject({
    handle: z.string(),
    id: requiredText,
    person_id: requiredText,
    platform: z.string(),
    user_id: requiredText,
  }),
  people_tags: z.looseObject({
    id: requiredText,
    person_id: requiredText,
    tag_id: requiredText,
    user_id: requiredText,
  }),
  tags: z.looseObject({ id: requiredText, label: z.string(), user_id: requiredText }),
};

type SyncRowWrite = { message: ShapeRowMessage; table: SyncTableKey };

function parseRow(table: SyncTableKey, value: unknown): Record<string, unknown> & { id: string } {
  return parseBoundary(value, ROW_SCHEMAS[table], `sync row in ${table}`);
}

function parseChange({ entityId, operation, table, value }: SyncChange): SyncRowWrite {
  if (operation === "delete") {
    return { message: { id: entityId, operation, value: {} }, table };
  }
  const row = parseRow(table, value);
  return { message: { id: row.id, operation, value: row }, table };
}

/**
 * Checks each row of a pull. It writes nothing, so a `BoundaryDataError` leaves every table
 * and the cursor as they are.
 */
function parseSyncBatches(batches: readonly SyncBatch[]): SyncRowWrite[][] {
  return batches.map((batch) => batch.changes.map(parseChange));
}

/** Checks each row of a bootstrap, before the first write. */
function parseBootstrapTables(tables: SyncBootstrapTables): SyncRowWrite[] {
  return SYNC_TABLE_KEYS.flatMap((table) =>
    tables[table].map((value): SyncRowWrite => {
      const row = parseRow(table, value);
      return { message: { id: row.id, operation: "insert", value: row }, table };
    }),
  );
}

export type { SyncRowWrite };
export { parseBootstrapTables, parseSyncBatches };
