import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, it } from "node:test";
import { BoundaryDataError } from "@bondery/helpers/boundary";
import {
  SYNC_TABLE_KEYS,
  type SyncBatch,
  type SyncBootstrapTables,
  type SyncTableKey,
} from "@bondery/schemas/sync";
import type { SQLiteDatabase } from "expo-sqlite";
import { runSyncMigrations } from "../schema/migrations.ts";
import { writeBootstrapTables, writeSyncBatches } from "./apply-rows.ts";

const USER = "user-1";
const PERSON = { first_name: "Ada", id: "person-1", user_id: USER };
const CHILD = { id: "child-1", person_id: PERSON.id, user_id: USER };

/** One valid row per table, with the columns that the table cannot do without. */
const ROWS: Record<SyncTableKey, Record<string, unknown>> = {
  groups: { id: "group-1", label: "Team", user_id: USER },
  people: PERSON,
  people_addresses: { ...CHILD, type: "home", value: "1 Main St" },
  people_emails: { ...CHILD, type: "home", value: "ada@example.com" },
  people_groups: { ...CHILD, group_id: "group-1" },
  people_important_dates: { ...CHILD, date: "1815-12-10", type: "birthday" },
  people_phones: { ...CHILD, type: "home", value: "123" },
  people_socials: { ...CHILD, handle: "ada", platform: "linkedin" },
  people_tags: { ...CHILD, tag_id: "tag-1" },
  tags: { id: "tag-1", label: "Friends", user_id: USER },
};

/** The real schema on the SQLite of Node, behind the part of the Expo API that sync uses. */
function openDatabase() {
  const sqlite = new DatabaseSync(":memory:");
  const double = {
    execSync: (sql: string) => sqlite.exec(sql),
    getAllSync: (sql: string, ...params: string[]) => sqlite.prepare(sql).all(...params),
    getFirstSync: (sql: string, ...params: string[]) => sqlite.prepare(sql).get(...params) ?? null,
    runSync: (sql: string, ...params: string[]) => sqlite.prepare(sql).run(...params),
    withTransactionSync: (run: () => void) => {
      sqlite.exec("BEGIN");
      try {
        run();
        sqlite.exec("COMMIT");
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
  };
  const db = double as unknown as SQLiteDatabase;
  runSyncMigrations(db);
  return { db, sqlite };
}

function upsert(table: SyncTableKey, value: Record<string, unknown> | null): SyncBatch {
  const entityId = "019b76da-a800-7c5f-8f3e-3b1c2d4e5f60";
  return { changes: [{ entityId, operation: "update", table, value }], serverSequence: 1 };
}

function bootstrapOf(tables: Partial<SyncBootstrapTables>): SyncBootstrapTables {
  const empty = Object.fromEntries(SYNC_TABLE_KEYS.map((key) => [key, []]));
  return { ...(empty as unknown as SyncBootstrapTables), ...tables };
}

describe("sync row writes", () => {
  let db: SQLiteDatabase;
  let sqlite: DatabaseSync;

  beforeEach(() => {
    ({ db, sqlite } = openDatabase());
  });

  const countOf = (table: string) =>
    sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get()?.["n"];
  const writeOf = (table: SyncTableKey, row: Record<string, unknown>) => () =>
    writeSyncBatches(db, [upsert(table, row)]);
  const firstName = () => sqlite.prepare("SELECT first_name FROM people").get()?.["first_name"];

  it("writes one row in each table", () => {
    writeSyncBatches(
      db,
      SYNC_TABLE_KEYS.map((table) => upsert(table, ROWS[table])),
    );
    for (const table of SYNC_TABLE_KEYS) {
      assert.equal(countOf(table), 1, table);
    }
  });

  it("accepts a column from a newer API", () => {
    writeSyncBatches(db, [upsert("people", { ...PERSON, pronouns: { subject: "she" } })]);
    assert.equal(firstName(), "Ada");
  });

  it("requires each column that the table cannot fill", () => {
    for (const table of SYNC_TABLE_KEYS) {
      const required = sqlite
        .prepare(`PRAGMA table_info(${table})`)
        .all()
        .filter((column) => column["notnull"] === 1 && column["dflt_value"] === null)
        .map((column) => String(column["name"]));
      for (const column of required) {
        const { [column]: _removed, ...row } = ROWS[table];
        assert.throws(
          writeOf(table, row),
          (error) =>
            error instanceof BoundaryDataError && error.issues.join() === `${column} invalid_type`,
          `${table}.${column}`,
        );
      }
    }
  });

  it("writes nothing when a later batch has a bad row", () => {
    writeSyncBatches(db, [upsert("people", PERSON)]);

    assert.throws(
      () =>
        writeSyncBatches(db, [
          upsert("people", { ...PERSON, first_name: "Grace" }),
          upsert("tags", { label: "no id" }),
        ]),
      BoundaryDataError,
    );
    assert.equal(firstName(), "Ada");
    assert.equal(countOf("tags"), 0);
  });

  it("does not clear a person for an update without a row", () => {
    writeSyncBatches(db, [upsert("people", PERSON)]);

    assert.throws(() => writeSyncBatches(db, [upsert("people", null)]), BoundaryDataError);
    assert.equal(firstName(), "Ada");
  });

  it("writes no table of a bootstrap with one bad row", () => {
    assert.throws(
      () => writeBootstrapTables(db, bootstrapOf({ people: [PERSON], tags: [{ id: "tag-1" }] })),
      BoundaryDataError,
    );
    assert.equal(countOf("people"), 0);
  });

  it("deletes by the entity id", () => {
    const id = "019b76da-a800-7c5f-8f3e-3b1c2d4e5f60";
    writeSyncBatches(db, [upsert("people", { ...PERSON, id })]);
    writeSyncBatches(db, [
      {
        changes: [{ entityId: id, operation: "delete", table: "people", value: null }],
        serverSequence: 2,
      },
    ]);
    assert.equal(countOf("people"), 0);
  });
});
