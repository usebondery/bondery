import type { ImportantDate, ImportantDateType } from "@bondery/schemas";
import {
  getUserLocalDate,
  saveContactImportantDates,
  toImportantDate,
} from "../../lib/contacts/important-dates.js";
import { conflict, internal } from "../../lib/platform/errors/http-errors.js";
import { withSyncedWriteResult } from "../../lib/sync/synced-write.js";
import { type DomainContext, DomainError } from "../_shared/context.js";
import { domainDb } from "../_shared/domain-db.js";
import { captureCurrentSyncTxid } from "../_shared/with-txid.js";

interface ReplaceImportantDateInput {
  date: string;
  id: string;
  note?: string | null;
  notifyDaysBefore?: number | null;
  type: ImportantDateType;
}

export type { ReplaceImportantDateInput };

export async function replaceImportantDates(
  ctx: DomainContext,
  personId: string,
  dates: ReplaceImportantDateInput[],
): Promise<{
  data: { dates: ImportantDate[] };
  txid: string;
  serverSequence: number;
}> {
  const { user } = ctx;

  // The wire schema checks the shape only, so month 13 reaches this point.
  if (dates.some((event) => Number.isNaN(Date.parse(event.date)))) {
    throw new DomainError("Invalid important date", 400, "bad_request");
  }

  if (new Set(dates.map((event) => event.id)).size !== dates.length) {
    throw conflict("Duplicate important date", "important_date_duplicate");
  }

  try {
    const { serverSequence, value } = await withSyncedWriteResult(ctx, async (sw) => {
      const [person] = await sw.db.$queryRaw<{ id: string }[]>`
        SELECT id FROM people
        WHERE id = ${personId}::uuid AND user_id = ${sw.userId}::uuid
        FOR UPDATE
      `;

      if (!person) {
        throw new DomainError("Contact not found", 404, "contact_not_found");
      }

      await saveContactImportantDates(
        sw,
        personId,
        dates.map((event) => ({
          date: new Date(event.date),
          id: event.id,
          note: event.note?.trim() ? event.note.trim() : null,
          notifyDaysBefore: event.notifyDaysBefore ?? null,
          type: event.type,
        })),
      );
      const savedRows = await sw.db.peopleImportantDate.findMany({
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        where: { personId, userId: user.id },
      });
      const txid = await captureCurrentSyncTxid(sw.db);
      return { dates: savedRows, txid };
    });

    const today = await getUserLocalDate(domainDb(ctx), user.id);
    return {
      data: { dates: value.dates.map((row) => toImportantDate(row, today)) },
      serverSequence: serverSequence ?? 0,
      txid: value.txid,
    };
  } catch (error) {
    if (error instanceof DomainError) {
      throw error;
    }
    throw internal("contact_failed", error);
  }
}
