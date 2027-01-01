import type { PrismaClient } from "@bondery/db";
import { isValidUuid } from "@bondery/helpers/ids";
import type { SyncTableKey } from "@bondery/schemas/sync";
import { isUniqueViolation } from "../../domains/_shared/prisma-helpers.js";
import { badRequest } from "../platform/errors/http-errors.js";
import type { SyncedWrite } from "../sync/synced-write.js";

interface EntryOwner {
  personId: string;
  userId: string;
}

/** How one list of a contact (phones, emails, addresses, dates) is read and written. */
interface ContactListStore<Row extends { id: string }> {
  insert: (db: PrismaClient, owner: EntryOwner, rows: Row[]) => Promise<unknown>;
  /** Every stored row of the contact, with the same fields that `update` writes. */
  load: (db: PrismaClient, owner: EntryOwner) => Promise<Row[]>;
  remove: (db: PrismaClient, owner: EntryOwner, ids: string[]) => Promise<unknown>;
  table: SyncTableKey;
  update: (db: PrismaClient, owner: EntryOwner, row: Row) => Promise<unknown>;
}

function isSameValue(left: unknown, right: unknown): boolean {
  if (left instanceof Date && right instanceof Date) {
    return left.getTime() === right.getTime();
  }
  return left === right;
}

function isSameRow<Row extends object>(stored: Row, next: Row): boolean {
  return (Object.keys(next) as (keyof Row)[]).every((key) => isSameValue(stored[key], next[key]));
}

/**
 * Makes the stored list of a contact equal to `next`, and touches only what differs.
 *
 * A row keeps its id and its creation time for as long as the caller sends its id. So other rows
 * can point to it, and the sync log carries one change for one edit. An entry with an unknown id is
 * inserted with that id. The primary key rejects an id that another contact already uses, so an
 * entry can never move from one contact or one account to another here.
 *
 * Callers must hold the row lock of the contact when two writers can change the same list.
 *
 * Returns the changed rows with their stored values from before.
 */
export async function saveContactList<Row extends { id: string }>(
  sw: SyncedWrite,
  store: ContactListStore<Row>,
  personId: string,
  next: Row[],
): Promise<{ after: Row; before: Row }[]> {
  const owner = { personId, userId: sw.userId };
  // A phone sends a change again after a 5xx, so a bad id must not reach the database.
  if (next.some((row) => !isValidUuid(row.id))) {
    throw badRequest("An entry id is not a UUID", "contact_invalid");
  }
  const nextIds = new Set(next.map((row) => row.id));
  if (nextIds.size !== next.length) {
    throw badRequest("Two entries have the same id", "contact_invalid");
  }

  const storedById = new Map((await store.load(sw.db, owner)).map((row) => [row.id, row]));
  const removedIds = [...storedById.keys()].filter((id) => !nextIds.has(id));
  const added = next.filter((row) => !storedById.has(row.id));
  const changed = next.flatMap((after) => {
    const before = storedById.get(after.id);
    return before !== undefined && !isSameRow(before, after) ? [{ after, before }] : [];
  });

  if (removedIds.length > 0) {
    await store.remove(sw.db, owner, removedIds);
    sw.remove(store.table, removedIds);
  }
  for (const { after } of changed) {
    await store.update(sw.db, owner, after);
  }
  if (added.length > 0) {
    try {
      await store.insert(sw.db, owner, added);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw badRequest("An entry id belongs to another contact", "contact_invalid", error);
      }
      throw error;
    }
  }
  sw.touch(
    store.table,
    [...changed.map(({ after }) => after), ...added].map((row) => row.id),
  );
  return changed;
}

export type { ContactListStore, EntryOwner };
