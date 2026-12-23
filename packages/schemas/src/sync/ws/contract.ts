import type { z } from "zod";
import type { Assert, IsEqual } from "#internal/type-equality.js";
import type {
  syncEmitMetaSchema,
  syncWsBatchSchema,
  syncWsHelloSchema,
  syncWsPingSchema,
  syncWsPongSchema,
  syncWsServerMessageSchema,
  syncWsTicketResponseSchema,
} from "#sync/ws/schema.js";
import type {
  SyncEmitMeta,
  SyncWsBatchMessage,
  SyncWsClientMessage,
  SyncWsHelloMessage,
  SyncWsPingMessage,
  SyncWsServerMessage,
  SyncWsTicketResponse,
} from "#sync/ws/types.js";

export type _SyncEmitMeta = Assert<IsEqual<SyncEmitMeta, z.infer<typeof syncEmitMetaSchema>>>;
export type _SyncWsHelloMessage = Assert<
  IsEqual<SyncWsHelloMessage, z.infer<typeof syncWsHelloSchema>>
>;
export type _SyncWsBatchMessage = Assert<
  IsEqual<SyncWsBatchMessage, z.infer<typeof syncWsBatchSchema>>
>;
export type _SyncWsPingMessage = Assert<
  IsEqual<SyncWsPingMessage, z.infer<typeof syncWsPingSchema>>
>;
export type _SyncWsServerMessage = Assert<
  IsEqual<SyncWsServerMessage, z.infer<typeof syncWsServerMessageSchema>>
>;
export type _SyncWsClientMessage = Assert<
  IsEqual<SyncWsClientMessage, z.infer<typeof syncWsPongSchema>>
>;
export type _SyncWsTicketResponse = Assert<
  IsEqual<SyncWsTicketResponse, z.infer<typeof syncWsTicketResponseSchema>>
>;
