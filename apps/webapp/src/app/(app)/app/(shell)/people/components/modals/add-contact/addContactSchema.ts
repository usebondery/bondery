import { createContactFromFullNameSchema } from "@bondery/helpers/forms";
import { createContactInputSchema } from "@bondery/schemas";
import { z } from "zod";
import type { AddContactFormValues } from "./addContactDraft";
import { type ContactDetailError, getDetailError } from "./contactDetails";

/** Path of a detail in the form values. Errors sit on its `value`. */
export function detailPath(index: number): `details.${number}` {
  return `details.${index}`;
}

export function createAddContactSchema(
  defaultPrefix: string,
  detailMessages: Record<ContactDetailError, string>,
) {
  return z
    .object({
      details: z.custom<AddContactFormValues["details"]>((value) => Array.isArray(value)),
      fullName: createContactInputSchema.shape.fullName,
    })
    .superRefine(({ details, fullName }, context) => {
      const name = createContactFromFullNameSchema.safeParse({ fullName });
      for (const issue of name.success ? [] : name.error.issues) {
        context.addIssue({ code: "custom", message: issue.message, path: issue.path });
      }
      for (const [index, detail] of details.entries()) {
        const error = getDetailError(detail, details, defaultPrefix);
        if (error) {
          context.addIssue({
            code: "custom",
            message: detailMessages[error],
            path: ["details", index, "value"],
          });
        }
      }
    });
}
