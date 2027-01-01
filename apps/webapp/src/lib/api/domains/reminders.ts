import type { UpcomingReminder } from "@bondery/schemas";
import { upcomingRemindersResponseSchema } from "@bondery/schemas";
import { clientApiJson } from "@/lib/api/client";
import { parseUpcomingReminders, UPCOMING_REMINDERS_API_PATH } from "@/lib/api/resources/reminders";

export async function getUpcomingReminders(): Promise<UpcomingReminder[]> {
  const raw = await clientApiJson(UPCOMING_REMINDERS_API_PATH, upcomingRemindersResponseSchema);
  return parseUpcomingReminders(raw);
}
