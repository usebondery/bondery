import "server-only";

import type { UpcomingReminder } from "@bondery/schemas";
import { upcomingRemindersResponseSchema } from "@bondery/schemas";
import { parseUpcomingReminders, UPCOMING_REMINDERS_API_PATH } from "@/lib/api/resources/reminders";
import { type ServerApiFetchOptions, serverApiJson } from "@/lib/api/server";

type ReadOptions = Pick<ServerApiFetchOptions, "cache" | "next" | "transportPolicy">;

const REMINDERS_TAG = { next: { tags: ["reminders", "contacts"] } } satisfies ServerApiFetchOptions;

export async function getUpcomingRemindersServer(
  options: ReadOptions = {},
): Promise<UpcomingReminder[]> {
  const raw = await serverApiJson(
    UPCOMING_REMINDERS_API_PATH,
    upcomingRemindersResponseSchema,
    undefined,
    { ...REMINDERS_TAG, ...options },
  );
  return parseUpcomingReminders(raw);
}
