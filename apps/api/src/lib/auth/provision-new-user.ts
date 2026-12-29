/**
 * Creates the rows that every account needs: the settings and the "myself" contact.
 *
 * Better Auth owns the user row and runs `databaseHooks.user.create.after` when that row is
 * committed, so these two rows cannot share its transaction. They share one of their own: an
 * account has both or neither. Safe to repeat, and safe in parallel.
 */
import type { SupportedLocale as DbSupportedLocale, PrismaClient } from "@bondery/db";
import {
  coerceSupportedLocale,
  DEFAULT_LOCALE,
  type SupportedLocale,
} from "@bondery/schemas/locale/supported-locale";
import { firstAiUsagePeriodEnd } from "../chat/ai-usage-period.js";
import { clampContactIdentity } from "../contacts/clamp-identity.js";
import { withSyncedWrite } from "../sync/synced-write.js";
import { resolveNewUserDisplayName, splitDisplayName } from "./new-user-name.js";

const DEFAULT_REMINDER_SEND_HOUR = "08:00:00";

export async function provisionNewUser(params: {
  /** Defaults to the shared client. */
  db?: PrismaClient;
  email?: string | null;
  locale?: SupportedLocale;
  name?: string | null;
  userId: string;
}): Promise<{ settingsCreated: boolean }> {
  const { db, userId } = params;
  const locale = coerceSupportedLocale(params.locale ?? DEFAULT_LOCALE) as DbSupportedLocale;
  const now = new Date();
  const { firstName, lastName } = clampContactIdentity(
    splitDisplayName(resolveNewUserDisplayName({ email: params.email, name: params.name })),
  );

  return withSyncedWrite({ db, user: { id: userId } }, async (sw) => {
    // `skipDuplicates` and not a caught error: after a failed statement, Postgres refuses the rest.
    const settings = await sw.db.userSettings.createMany({
      data: [
        {
          aiMessagesMonthResetAt: firstAiUsagePeriodEnd(now),
          language: locale,
          nextReminderAtUtc: now,
          reminderSendHour: DEFAULT_REMINDER_SEND_HOUR,
          timezone: "UTC",
          userId,
        },
      ],
      skipDuplicates: true,
    });

    const myself = await sw.db.people.findFirst({
      select: { id: true },
      where: { myself: true, userId },
    });
    if (!myself) {
      const created = await sw.db.people.createMany({
        data: [{ firstName, id: userId, lastName, myself: true, userId }],
        skipDuplicates: true,
      });
      // The row goes to the sync log, so a phone that signs in later still gets it.
      if (created.count > 0) {
        sw.touch("people", [userId]);
      }
    }

    return { settingsCreated: settings.count > 0 };
  });
}
