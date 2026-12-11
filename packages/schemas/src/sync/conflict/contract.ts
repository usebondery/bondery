import type { z } from "zod";
import type { Assert, IsEqual } from "#internal/type-equality.js";
import type { syncConflictErrorResponseSchema } from "#sync/conflict/schema.js";
import type { SyncConflictErrorResponse } from "#sync/conflict/types.js";

export type _SyncConflictErrorResponse = Assert<
  IsEqual<SyncConflictErrorResponse, z.infer<typeof syncConflictErrorResponseSchema>>
>;
