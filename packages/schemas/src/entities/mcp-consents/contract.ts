import type { z } from "zod";
import type {
  mcpConsentListItemSchema,
  mcpConsentsListResponseSchema,
} from "#entities/mcp-consents/schema.js";
import type { McpConsentListItem, McpConsentsListResponse } from "#entities/mcp-consents/types.js";
import type { Assert, IsEqual } from "#internal/type-equality.js";

export type _McpConsentListItem = Assert<
  IsEqual<McpConsentListItem, z.infer<typeof mcpConsentListItemSchema>>
>;
export type _McpConsentsListResponse = Assert<
  IsEqual<McpConsentsListResponse, z.infer<typeof mcpConsentsListResponseSchema>>
>;
