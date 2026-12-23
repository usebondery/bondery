import { nextOccurrence } from "@bondery/helpers/date";
import type { AvatarTransformOptions, UpcomingReminder } from "@bondery/schemas";
import type { DomainContext } from "../../domains/_shared/context.js";
import { domainDb } from "../../domains/_shared/domain-db.js";
import { getUserLocalDate, toImportantDate } from "../../lib/contacts/important-dates.js";
import { notFound } from "../../lib/platform/errors/http-errors.js";
import { toContactPreview } from "./queries-shared.js";

export async function listContactImportantDates(ctx: DomainContext, personId: string) {
  const db = domainDb(ctx);
  const { user } = ctx;

  const person = await db.people.findFirst({
    select: { id: true },
    where: { id: personId, userId: user.id },
  });

  if (!person) {
    throw notFound("Contact not found", "contact_not_found");
  }

  const rows = await db.peopleImportantDate.findMany({
    orderBy: { createdAt: "asc" },
    where: { personId, userId: user.id },
  });

  const today = await getUserLocalDate(db, user.id);
  return {
    dates: rows.map((row) => toImportantDate(row, today)),
  };
}

/** Important dates with a reminder whose next occurrence is within one month, soonest first. */
export async function listUpcomingReminders(
  ctx: DomainContext,
  avatarOptions?: AvatarTransformOptions,
) {
  const db = domainDb(ctx);
  const { user } = ctx;

  const today = await getUserLocalDate(db, user.id);
  const end = new Date(today);
  end.setUTCMonth(end.getUTCMonth() + 1);
  const endDate = end.toISOString().slice(0, 10);

  const rows = await db.peopleImportantDate.findMany({
    include: {
      person: {
        select: {
          avatarUpdatedAt: true,
          firstName: true,
          hasAvatar: true,
          id: true,
          lastName: true,
        },
      },
    },
    where: { notifyDaysBefore: { not: null }, userId: user.id },
  });

  const upcoming = rows
    .map((row) => ({
      occurrenceDate: nextOccurrence(row.date.toISOString().slice(0, 10), today),
      row,
    }))
    .filter(({ occurrenceDate }) => occurrenceDate <= endDate)
    .sort(
      (a, b) =>
        a.occurrenceDate.localeCompare(b.occurrenceDate) || a.row.id.localeCompare(b.row.id),
    );

  const sentRows =
    upcoming.length === 0
      ? []
      : await db.reminderSentOccurrence.findMany({
          select: { createdAt: true, occurrenceDate: true, personId: true, type: true },
          where: {
            occurrenceDate: {
              in: [...new Set(upcoming.map((item) => item.occurrenceDate))].map(
                (day) => new Date(day),
              ),
            },
            userId: user.id,
          },
        });
  const sentAtByOccurrence = new Map(
    sentRows.map((sent) => [
      `${sent.personId}|${sent.type}|${sent.occurrenceDate.toISOString().slice(0, 10)}`,
      sent.createdAt.toISOString(),
    ]),
  );

  const reminders: UpcomingReminder[] = upcoming.map(({ occurrenceDate, row }) => {
    const notificationSentAt =
      sentAtByOccurrence.get(`${row.personId}|${row.type}|${occurrenceDate}`) ?? null;

    return {
      importantDate: toImportantDate(row, today),
      notificationSent: notificationSentAt !== null,
      notificationSentAt,
      occurrenceDate,
      person: toContactPreview(user.id, row.person, avatarOptions),
    };
  });

  return { reminders };
}
