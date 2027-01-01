import { replaceImportantDateDraftsSchema } from "@bondery/schemas";
import { z } from "zod";
import type { DomainContext } from "../../domains/_shared/context.js";
import { replaceImportantDates } from "../../domains/contacts/important-dates.js";
import { importantDateEntryKey } from "../../lib/contacts/match-stored-entries.js";
import {
  listContactImportantDates,
  listUpcomingReminders,
} from "../contacts/queries-important-dates.js";
import { ASSISTANT_COLLECTION_CAP } from "./collection-cap.js";
import { withEntryIds } from "./list-entries.js";

export const getImportantDatesInputSchema = z.object({
  personId: z.string().uuid(),
});

export const updateImportantDatesInputSchema = z.object({
  dates: replaceImportantDateDraftsSchema.describe(
    "Important dates to store. Replaces the full set.",
  ),
  personId: z.string().uuid(),
});

export const getUpcomingRemindersInputSchema = z.object({});

export async function executeGetImportantDates(
  ctx: DomainContext,
  args: z.infer<typeof getImportantDatesInputSchema>,
) {
  return listContactImportantDates(ctx, args.personId);
}

export async function executeUpdateImportantDates(
  ctx: DomainContext,
  args: z.infer<typeof updateImportantDatesInputSchema>,
) {
  const { dates: stored } = await listContactImportantDates(ctx, args.personId);
  const { data } = await replaceImportantDates(
    ctx,
    args.personId,
    withEntryIds(args.dates, stored, importantDateEntryKey),
  );
  return { dates: data.dates };
}

export async function executeGetUpcomingReminders(ctx: DomainContext) {
  const { reminders } = await listUpcomingReminders(ctx);
  return { reminders: reminders.slice(0, ASSISTANT_COLLECTION_CAP) };
}
