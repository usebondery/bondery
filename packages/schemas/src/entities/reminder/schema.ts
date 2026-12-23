import { z } from "zod";
import { NOTIFY_DAY_BEFORE, NOTIFY_FEW_DAYS_BEFORE, NOTIFY_WEEK_BEFORE } from "#constants/index.js";
import { nullableDateTimeSchema } from "#entities/_shared/schema.js";
import { contactPreviewSchema } from "#entities/contact/schema.js";
import { importantDateSchema, importantDateTypeSchema } from "#entities/important-date/schema.js";
import type {
  ReminderDigestItem,
  ReminderDigestRequest,
  ReminderDigestResponse,
  ReminderDigestUser,
  UpcomingReminder,
  UpcomingRemindersResponse,
} from "#entities/reminder/types.js";

export const upcomingReminderSchema = z.object({
  importantDate: importantDateSchema.describe("Important date this reminder belongs to"),
  notificationSent: z.boolean().describe("True when the reminder email was sent"),
  notificationSentAt: nullableDateTimeSchema.describe("Time the reminder email was sent"),
  occurrenceDate: z
    .string()
    .describe(
      "Next day on which this date occurs, on or after today in the user's time zone (YYYY-MM-DD). Show this day: importantDate.date keeps the original year",
    ),
  person: contactPreviewSchema.describe("Contact this reminder belongs to"),
}) satisfies z.ZodType<UpcomingReminder>;

export const reminderDigestItemSchema = z.object({
  date: z.string(),
  daysRemaining: z.number().int(),
  note: z.union([z.string(), z.null()]).optional(),
  notifyDaysBefore: z.union([
    z.literal(NOTIFY_DAY_BEFORE),
    z.literal(NOTIFY_FEW_DAYS_BEFORE),
    z.literal(NOTIFY_WEEK_BEFORE),
  ]),
  notifyOn: z.string(),
  occurrenceDate: z.string(),
  personAvatar: z.union([z.string(), z.null()]).optional(),
  personId: z.string(),
  personName: z.string(),
  type: importantDateTypeSchema,
}) satisfies z.ZodType<ReminderDigestItem>;

export const reminderDigestUserSchema = z.object({
  email: z.string(),
  reminders: z.array(reminderDigestItemSchema),
  targetDate: z.string(),
  timezone: z.string().optional(),
  userId: z.string(),
}) satisfies z.ZodType<ReminderDigestUser>;

export const reminderDigestRequestSchema = z.object({
  targetDate: z.string(),
  users: z.array(reminderDigestUserSchema),
}) satisfies z.ZodType<ReminderDigestRequest>;

export const reminderDigestResponseSchema = z.object({
  failedUsers: z.number(),
  failures: z
    .array(
      z.object({
        email: z.string(),
        error: z.string(),
        userId: z.string(),
      }),
    )
    .optional(),
  sentUsers: z.number(),
  success: z.boolean(),
  targetDate: z.string(),
}) satisfies z.ZodType<ReminderDigestResponse>;

export const upcomingRemindersResponseSchema = z.object({
  reminders: z.array(upcomingReminderSchema).describe("Upcoming important-date reminders"),
}) satisfies z.ZodType<UpcomingRemindersResponse>;
