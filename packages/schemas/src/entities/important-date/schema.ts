import { z } from "zod";
import {
  CONTACT_FIELD_MAX_LENGTHS,
  CONTACT_LIMITS,
  IMPORTANT_DATE_TYPES,
  NOTIFY_DAY_BEFORE,
  NOTIFY_FEW_DAYS_BEFORE,
  NOTIFY_WEEK_BEFORE,
  upgradeLegacyYearlessDate,
} from "#constants/index.js";
import {
  contactListEntryIdSchema,
  entityAuditSchema,
  entityIdentitySchema,
  makeCollectionResponseSchema,
} from "#entities/_shared/schema.js";
import type {
  ImportantDate,
  ImportantDateDraftInput,
  ImportantDateInputValidated,
  ImportantDateNotifyDaysBefore,
  ImportantDateSheetOutput,
  ImportantDatesListResponse,
  ImportantDateType,
  ReplaceImportantDatesInput,
} from "#entities/important-date/types.js";

const isoDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/u, { error: "Date must be YYYY-MM-DD" });

const importantDateTypeSchema = z.enum(IMPORTANT_DATE_TYPES) satisfies z.ZodType<ImportantDateType>;

const importantDateNotifyDaysSchema: z.ZodType<ImportantDateNotifyDaysBefore> = z.union([
  z.literal(NOTIFY_DAY_BEFORE),
  z.literal(NOTIFY_FEW_DAYS_BEFORE),
  z.literal(NOTIFY_WEEK_BEFORE),
  z.null(),
]);

/** Wire/read shape — DB may return any integer before validation normalizes. */
const importantDateNotifyDaysWireSchema = z.number().int().nullable();

const IMPORTANT_DATE_DESCRIPTION =
  "Date in `YYYY-MM-DD` form. Year 1604 means the date has no year. Yearly repeats ignore the year.";

const importantDateCoreSchema = z.object({
  date: isoDateSchema.describe(IMPORTANT_DATE_DESCRIPTION),
  type: importantDateTypeSchema.describe("Kind of important date, such as birthday or anniversary"),
});

const importantDateNoteSchema = z.string().nullable().describe("Free-text note for this date");

const importantDateBaseFieldsSchema = importantDateCoreSchema.extend({
  note: importantDateNoteSchema,
  notifyDaysBefore: importantDateNotifyDaysWireSchema.describe(
    "Days before the date to send a reminder. Null disables reminders.",
  ),
});

const importantDateNotifyDaysInputSchema = z.preprocess((value) => {
  if (value === "none" || value === "") {
    return null;
  }

  if (typeof value === "string") {
    const parsed = Number.parseInt(value, 10);
    return Number.isNaN(parsed) ? value : parsed;
  }

  return value;
}, importantDateNotifyDaysSchema);

const importantDateSchema: z.ZodType<ImportantDate> = entityIdentitySchema
  .extend({
    personId: z.string().describe("Contact this date belongs to"),
    ...importantDateBaseFieldsSchema.shape,
    notifyOn: z
      .string()
      .nullable()
      .describe(
        "Day on which the reminder for the next occurrence opens, computed at read time in the user's time zone. Null when notifyDaysBefore is null",
      ),
  })
  .extend(entityAuditSchema.shape);

const importantDateInputObjectSchema = z.object({
  id: contactListEntryIdSchema,
  ...importantDateCoreSchema.shape,
  // Input only: a response never changes a stored date.
  date: isoDateSchema.transform(upgradeLegacyYearlessDate).describe(IMPORTANT_DATE_DESCRIPTION),
  note: z
    .string()
    .trim()
    .max(CONTACT_FIELD_MAX_LENGTHS.dateNote, {
      error: `Note must be at most ${CONTACT_FIELD_MAX_LENGTHS.dateNote} characters`,
    })
    .transform((value) => value || null)
    .nullable()
    .optional()
    .describe("Free-text note for this date"),
  notifyDaysBefore: importantDateNotifyDaysInputSchema
    .optional()
    .describe("Days before the date to send a reminder. Null disables reminders."),
});

/** One row in PUT /api/contacts/:id/important-dates body. */
const importantDateInputSchema: z.ZodType<ImportantDateInputValidated> =
  importantDateInputObjectSchema;

const importantDateDraftInputSchema = importantDateInputObjectSchema.extend({
  id: contactListEntryIdSchema
    .optional()
    .describe("Identifier of a stored date. Omit it for a new date."),
});

const importantDateSheetSchema = z
  .object({
    ...importantDateCoreSchema.shape,
    note: z
      .string()
      .max(CONTACT_FIELD_MAX_LENGTHS.dateNote, {
        error: `Note must be at most ${CONTACT_FIELD_MAX_LENGTHS.dateNote} characters`,
      })
      .default(""),
    notifyDaysBefore: z.enum(["none", "1", "3", "7"]).default("none"),
  })
  .transform((value) => ({
    date: value.date,
    note: value.note.trim() || null,
    notifyDaysBefore:
      value.notifyDaysBefore === "none" ? null : (Number(value.notifyDaysBefore) as 1 | 3 | 7),
    type: value.type,
  })) satisfies z.ZodType<ImportantDateSheetOutput>;

/** List-level business rules (mirrors web + mobile UI). */
function makeReplaceImportantDatesSchema<Entry extends { type: ImportantDateType }>(
  entrySchema: z.ZodType<Entry>,
) {
  return z
    .array(entrySchema)
    .max(CONTACT_LIMITS.maxImportantDates, {
      error: `Maximum of ${CONTACT_LIMITS.maxImportantDates} important dates allowed`,
    })
    .superRefine((dates, context) => {
      const birthdayCount = dates.filter((entry) => entry.type === "birthday").length;
      const namedayCount = dates.filter((entry) => entry.type === "nameday").length;

      if (birthdayCount > 1) {
        context.addIssue({
          code: "custom",
          message: "Only one birthday is allowed per contact",
        });
      }

      if (namedayCount > 1) {
        context.addIssue({
          code: "custom",
          message: "Only one nameday is allowed per contact",
        });
      }
    });
}

/** Full replace payload. */
const replaceImportantDatesSchema: z.ZodType<ReplaceImportantDatesInput> =
  makeReplaceImportantDatesSchema(importantDateInputSchema);

/** Full replace payload of an assistant tool, where a new date has no id. */
const replaceImportantDateDraftsSchema: z.ZodType<ImportantDateDraftInput[]> =
  makeReplaceImportantDatesSchema(importantDateDraftInputSchema);

const importantDatesListResponseSchema: z.ZodType<ImportantDatesListResponse> =
  makeCollectionResponseSchema("dates", importantDateSchema);

export {
  importantDateInputSchema,
  importantDateNotifyDaysSchema,
  importantDateSchema,
  importantDateSheetSchema,
  importantDatesListResponseSchema,
  importantDateTypeSchema,
  replaceImportantDateDraftsSchema,
  replaceImportantDatesSchema,
};
