import type { z } from "zod";
import type { contactNotesUpdateSchema } from "#entities/notes/schema.js";
import type { ContactNotesUpdateInput, ContactNotesUpdateOutput } from "#entities/notes/types.js";
import type { Assert, IsEqual } from "#internal/type-equality.js";

export type _ContactNotesUpdateInput = Assert<
  IsEqual<ContactNotesUpdateInput, z.input<typeof contactNotesUpdateSchema>>
>;
export type _ContactNotesUpdateOutput = Assert<
  IsEqual<ContactNotesUpdateOutput, z.output<typeof contactNotesUpdateSchema>>
>;
