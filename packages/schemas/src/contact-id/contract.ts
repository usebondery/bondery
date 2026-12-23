import type { z } from "zod";
import type { contactIdSchema } from "#contact-id/schema.js";
import type { ContactId } from "#contact-id/types.js";
import type { Assert, IsEqual } from "#internal/type-equality.js";

export type _ContactId = Assert<IsEqual<ContactId, z.infer<typeof contactIdSchema>>>;
