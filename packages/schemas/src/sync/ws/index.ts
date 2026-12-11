import {
  SYNC_WS_PROTOCOL_VERSION,
  syncWsPongSchema,
  syncWsServerMessageSchema,
} from "#sync/ws/schema.js";
import type {
  SyncWakeEvent,
  SyncWsBatchMessage,
  SyncWsClientMessage,
  SyncWsHelloMessage,
  SyncWsPingMessage,
  SyncWsServerMessage,
} from "#sync/ws/types.js";

const API_RE = /\/api$/u;
const PATTERN_5C2F2B24_RE = /\/+$/u;
const HTTP_RE = /^http:/u;
const HTTPS_RE = /^https:/u;

export {
  SYNC_WS_PROTOCOL_VERSION,
  syncEmitMetaSchema,
  syncTableKeySchema,
  syncWsBatchSchema,
  syncWsHelloSchema,
  syncWsPingSchema,
  syncWsPongSchema,
  syncWsServerMessageSchema,
  syncWsTicketResponseSchema,
} from "#sync/ws/schema.js";
export type {
  SyncEmitMeta,
  SyncWakeEvent,
  SyncWsBatchMessage,
  SyncWsClientMessage,
  SyncWsHelloMessage,
  SyncWsPingMessage,
  SyncWsProtocolVersion,
  SyncWsServerMessage,
  SyncWsTicketResponse,
} from "#sync/ws/types.js";

export function parseSyncWsServerMessage(raw: unknown): SyncWsServerMessage | null {
  const parsed = syncWsServerMessageSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export function parseSyncWsClientMessage(raw: unknown): SyncWsClientMessage | null {
  const parsed = syncWsPongSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export function buildSyncWsUrl(apiBaseUrl: string, ticket: string): string {
  const base = apiBaseUrl.replace(PATTERN_5C2F2B24_RE, "").replace(API_RE, "");
  const wsBase = base.replace(HTTP_RE, "ws:").replace(HTTPS_RE, "wss:");
  const path = "/sync/ws";
  const url = new URL(`${wsBase}${path}`);
  url.searchParams.set("ticket", ticket);
  return url.toString();
}

/** Same-origin BFF WebSocket URL for the webapp (proxied to the API). */
export function buildBffSyncWsUrl(origin: string, ticket: string): string {
  const wsBase = origin
    .replace(PATTERN_5C2F2B24_RE, "")
    .replace(HTTP_RE, "ws:")
    .replace(HTTPS_RE, "wss:");
  const url = new URL(`${wsBase}/api/sync/ws`);
  url.searchParams.set("ticket", ticket);
  return url.toString();
}

export function toSyncWsBatchMessage(event: SyncWakeEvent): SyncWsBatchMessage {
  return {
    affectedTables: event.affectedTables,
    serverSequence: event.serverSequence,
    type: "sync.batch",
    v: SYNC_WS_PROTOCOL_VERSION,
    ...(event.sourceDeviceId ? { sourceDeviceId: event.sourceDeviceId } : {}),
  };
}

export function toSyncWsHelloMessage(serverSequence: number): SyncWsHelloMessage {
  return {
    serverSequence,
    type: "sync.hello",
    v: SYNC_WS_PROTOCOL_VERSION,
  };
}

export function toSyncWsPingMessage(): SyncWsPingMessage {
  return {
    type: "ping",
    v: SYNC_WS_PROTOCOL_VERSION,
  };
}
