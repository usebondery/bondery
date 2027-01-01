import { CONTACT_LIMITS, type PhoneEntry, phoneEntryInputSchema } from "@bondery/schemas";
import { z } from "zod";
import { normalizePhoneParts } from "#phone/phone-normalize.js";

type PhoneEntryInput = z.input<typeof phoneEntryInputSchema>;

/**
 * Server/client phone row schema with normalization injected via default country.
 */
export function createPhoneEntrySchema(
  defaultCountry: string | null,
): z.ZodType<PhoneEntry, PhoneEntryInput> {
  return phoneEntryInputSchema
    .superRefine((entry, context) => {
      const normalized = normalizePhoneParts(entry.prefix, entry.value, { defaultCountry });
      if ("error" in normalized) {
        context.addIssue({
          code: "custom",
          message: "Invalid phone number",
          path: ["value"],
        });
      }
    })
    .transform((entry): PhoneEntry => {
      const normalized = normalizePhoneParts(entry.prefix, entry.value, { defaultCountry });
      if ("error" in normalized) {
        return {
          id: entry.id,
          preferred: entry.preferred ?? false,
          prefix: entry.prefix.trim(),
          type: entry.type,
          value: entry.value.replace(/\D/gu, ""),
        };
      }

      return {
        id: entry.id,
        preferred: entry.preferred ?? false,
        prefix: normalized.prefix,
        type: entry.type,
        value: normalized.value,
      };
    });
}

export function createReplacePhonesSchema(
  defaultCountry: string | null,
): z.ZodType<PhoneEntry[], PhoneEntryInput[]> {
  return z.array(createPhoneEntrySchema(defaultCountry)).max(CONTACT_LIMITS.maxPhones, {
    error: `Maximum of ${CONTACT_LIMITS.maxPhones} phone numbers allowed`,
  });
}
