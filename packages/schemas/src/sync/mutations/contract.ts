import type { z } from "zod";
import type { Assert, IsEqual } from "#internal/type-equality.js";
import type {
  contactReplaceImportantDatesPayloadSchema,
  syncMutationTypeSchema,
} from "#sync/mutations/schema.js";
import type {
  ContactReplaceImportantDatesPayload,
  SyncMutationType,
} from "#sync/mutations/types.js";

export type _SyncMutationType = Assert<
  IsEqual<SyncMutationType, z.infer<typeof syncMutationTypeSchema>>
>;
export type _ContactReplaceImportantDatesPayload = Assert<
  IsEqual<
    ContactReplaceImportantDatesPayload,
    z.infer<typeof contactReplaceImportantDatesPayloadSchema>
  >
>;
