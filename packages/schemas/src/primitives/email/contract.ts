import type { z } from "zod";
import type { Assert, IsEqual } from "#internal/type-equality.js";
import type { emailAddressSchema, loginEmailFormSchema } from "#primitives/email/schema.js";
import type { EmailAddress, LoginEmailFormValues } from "#primitives/email/types.js";

export type _EmailAddress = Assert<IsEqual<EmailAddress, z.infer<typeof emailAddressSchema>>>;
export type _LoginEmailFormValues = Assert<
  IsEqual<LoginEmailFormValues, z.infer<typeof loginEmailFormSchema>>
>;
