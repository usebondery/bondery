import type { ContactPreview } from "#entities/contact/types.js";
import type { ImportantDate, ImportantDateType } from "#entities/important-date/types.js";

export interface UpcomingReminder {
  importantDate: ImportantDate;
  notificationSent: boolean;
  notificationSentAt: string | null;
  occurrenceDate: string;
  person: ContactPreview;
}

export interface ReminderDigestItem {
  date: string;
  daysRemaining: number;
  note?: string | null;
  notifyDaysBefore: 1 | 3 | 7;
  notifyOn: string;
  occurrenceDate: string;
  personAvatar?: string | null;
  personId: string;
  personName: string;
  type: ImportantDateType;
}

export interface ReminderDigestUser {
  email: string;
  reminders: ReminderDigestItem[];
  targetDate: string;
  timezone?: string;
  userId: string;
}

export interface ReminderDigestRequest {
  targetDate: string;
  users: ReminderDigestUser[];
}

export interface ReminderDigestResponse {
  failedUsers: number;
  failures?: { email: string; error: string; userId: string }[];
  sentUsers: number;
  success: boolean;
  targetDate: string;
}

export interface UpcomingRemindersResponse {
  reminders: UpcomingReminder[];
}
