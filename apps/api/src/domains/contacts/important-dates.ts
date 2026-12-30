import { generateId } from "@bondery/helpers/ids";
import type { ImportantDate, ImportantDateType } from "@bondery/schemas";
import { getUserLocalDate, toImportantDate } from "../../lib/contacts/important-dates.js";
import { conflict, internal } from "../../lib/platform/errors/http-errors.js";
import { withSyncedWriteResult } from "../../lib/sync/synced-write.js";
import { type DomainContext, DomainError } from "../_shared/context.js";
import { domainDb } from "../_shared/domain-db.js";
import { isUniqueViolation } from "../_shared/prisma-helpers.js";
import { captureCurrentSyncTxid } from "../_shared/with-txid.js";

interface ReplaceImportantDateInput {
  date: string;
  id?: string;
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

      const priorRows = await sw.db.peopleImportantDate.findMany({
        select: { id: true },
        where: { personId, userId: user.id },
      });
      const priorIds = priorRows.map((row) => row.id);

      await sw.db.peopleImportantDate.deleteMany({
        where: { personId, userId: user.id },
      });

      if (dates.length === 0) {
        sw.remove("people_important_dates", priorIds);
        const txid = await captureCurrentSyncTxid(sw.db);
        return { dates: [], txid };
      }

      const insertedRows = await sw.db.peopleImportantDate.createManyAndReturn({
        data: dates.map((event) => ({
          date: new Date(event.date),
          id: event.id ?? generateId(),
          note: event.note?.trim() ? event.note.trim() : null,
          notifyDaysBefore: event.notifyDaysBefore ?? null,
          personId,
          type: event.type,
          userId: user.id,
        })),
      });

      insertedRows.sort((left, right) => left.createdAt.getTime() - right.createdAt.getTime());

      sw.remove("people_important_dates", priorIds);
      sw.touch(
        "people_important_dates",
        insertedRows.map((row) => row.id),
      );
      const txid = await captureCurrentSyncTxid(sw.db);
      return { dates: insertedRows, txid };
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
    if (isUniqueViolation(error)) {
      throw conflict("Duplicate important date", "important_date_duplicate", error);
    }
    throw internal("contact_failed", error);
  }
}
