import type { PrismaClient } from "@bondery/db";
import { formatCalendarDateInTimeZone, getReminderWindow } from "@bondery/helpers/date";
import type { ImportantDate, ImportantDateType } from "@bondery/schemas";
import type { SyncedWrite } from "../sync/synced-write.js";
import { type ContactListStore, saveContactList } from "./save-contact-list.js";

interface ImportantDateRow {
  date: Date;
  id: string;
  note: string | null;
  notifyDaysBefore: number | null;
  type: string;
}

const importantDateStore: ContactListStore<ImportantDateRow> = {
  insert: (db, owner, rows) =>
    db.peopleImportantDate.createMany({ data: rows.map((row) => ({ ...row, ...owner })) }),
  load: (db, owner) =>
    db.peopleImportantDate.findMany({
      select: { date: true, id: true, note: true, notifyDaysBefore: true, type: true },
      where: owner,
    }),
  remove: (db, owner, ids) =>
    db.peopleImportantDate.deleteMany({ where: { ...owner, id: { in: ids } } }),
  table: "people_important_dates",
  update: (db, owner, { id, ...data }) =>
    db.peopleImportantDate.updateMany({ data, where: { ...owner, id } }),
};

/** Saves the important dates of a contact. See `saveContactList`. */
export async function saveContactImportantDates(
  sw: SyncedWrite,
  personId: string,
  dates: ImportantDateRow[],
): Promise<void> {
  const rows = dates.map(({ date, id, note, notifyDaysBefore, type }) => ({
    date,
    id,
    note,
    notifyDaysBefore,
    type,
  }));
  await saveContactList(sw, importantDateStore, personId, rows);
}

/** Today's calendar day in the user's time zone. No or an unknown time zone means UTC. */
export async function getUserLocalDate(
  db: PrismaClient,
  userId: string,
  now: Date = new Date(),
): Promise<string> {
  const settings = await db.userSettings.findUnique({
    select: { timezone: true },
    where: { userId },
  });
  return formatCalendarDateInTimeZone(now, settings?.timezone ?? "UTC");
}

/**
 * The public shape of an important date. `notifyOn` is not stored: it follows from the next
 * occurrence on or after `today`, the user's local day.
 */
export function toImportantDate(
  row: {
    createdAt: Date;
    date: Date;
    id: string;
    note: string | null;
    notifyDaysBefore: number | null;
    personId: string;
    type: string;
    updatedAt: Date;
    userId: string;
  },
  today: string,
): ImportantDate {
  const date = row.date.toISOString().slice(0, 10);

  return {
    createdAt: row.createdAt.toISOString(),
    date,
    id: row.id,
    note: row.note,
    notifyDaysBefore: row.notifyDaysBefore,
    notifyOn:
      row.notifyDaysBefore === null
        ? null
        : getReminderWindow(date, row.notifyDaysBefore, today).notifyOn,
    personId: row.personId,
    type: row.type as ImportantDateType,
    updatedAt: row.updatedAt.toISOString(),
    userId: row.userId,
  };
}
