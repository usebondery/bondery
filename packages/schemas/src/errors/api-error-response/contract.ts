import type { z } from "zod";
import type {
  apiErrorBodySchema,
  apiErrorResponseSchema,
} from "#errors/api-error-response/schema.js";
import type { ApiErrorBody, ApiErrorResponse } from "#errors/api-error-response/types.js";
import type { Assert, IsEqual } from "#internal/type-equality.js";

export type _ApiErrorBody = Assert<IsEqual<ApiErrorBody, z.infer<typeof apiErrorBodySchema>>>;
export type _ApiErrorResponse = Assert<
  IsEqual<ApiErrorResponse, z.infer<typeof apiErrorResponseSchema>>
>;
