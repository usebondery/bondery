import { z } from "zod";
import { bridgeEnvelopeSchema, bridgeRecentUrnsSchema } from "#bridge/dispatch-schema.js";
import {
  BRIDGE_DISCOVER_CONNECTIONS_MAX,
  BRIDGE_DISCOVER_STOP_VALUES,
  BRIDGE_DISPLAY_NAME_MAX_LENGTH,
  BRIDGE_ERROR_MESSAGE_MAX_LENGTH,
  BRIDGE_PROTOCOL_ERROR_CODES,
} from "#bridge/limits.js";
import type { LinkedInConnectionItem, LinkedInEnrichment } from "#bridge/linkedin.js";
import {
  LINKEDIN_HANDLE_MAX_LENGTH,
  LINKEDIN_PHOTO_URL_MAX_LENGTH,
  linkedInConnectionItemSchema,
  linkedInEnrichmentSchema,
} from "#bridge/linkedin.js";

type BridgeProtocolErrorCode = (typeof BRIDGE_PROTOCOL_ERROR_CODES)[number];
type BridgeDiscoverStop = (typeof BRIDGE_DISCOVER_STOP_VALUES)[number];

interface BridgeSessionSignedIn {
  displayName: string;
  /** Photo of the signed-in member. Null when LinkedIn has none. */
  photoUrl: string | null;
  /** LinkedIn public handle of the signed-in member. The tray stores it with the display name. */
  publicIdentifier: string;
  status: "signed_in";
}

interface BridgeSessionSignedOut {
  status: "signed_out";
}

interface BridgeSessionChallenge {
  status: "challenge";
}

interface BridgeSessionRestricted {
  status: "restricted";
}

type BridgeSessionResult =
  | BridgeSessionChallenge
  | BridgeSessionRestricted
  | BridgeSessionSignedIn
  | BridgeSessionSignedOut;

interface BridgeBaselineResult {
  recentUrns: string[];
  watermarkMs: number | null;
}

interface BridgeDiscoverResult {
  connections: LinkedInConnectionItem[];
  recentUrns: string[];
  stopReason: BridgeDiscoverStop;
  /** Watermark to store after this scan. Null when the list was empty and none was passed. */
  watermarkMs: number | null;
}

type BridgeEnrichResult = LinkedInEnrichment;

interface BridgeProtocolError {
  code: BridgeProtocolErrorCode;
  message: string;
}

interface BridgeReplyOk<TResult> {
  ok: true;
  requestId: string;
  result: TResult;
  runId: string;
  v: 1;
}

interface BridgeReplyError {
  error: BridgeProtocolError;
  ok: false;
  requestId: string;
  runId: string;
  v: 1;
}

type BridgeReply =
  | BridgeReplyError
  | BridgeReplyOk<BridgeBaselineResult>
  | BridgeReplyOk<BridgeDiscoverResult>
  | BridgeReplyOk<BridgeEnrichResult>
  | BridgeReplyOk<BridgeSessionResult>;

const HTTPS_PROTOCOL = /^https$/u;

const bridgeSessionResultSchema = z.discriminatedUnion("status", [
  z
    .object({
      displayName: z
        .string()
        .min(1)
        .max(BRIDGE_DISPLAY_NAME_MAX_LENGTH)
        .describe("Name LinkedIn shows for the signed-in member"),
      photoUrl: z
        .url({ protocol: HTTPS_PROTOCOL })
        .max(LINKEDIN_PHOTO_URL_MAX_LENGTH)
        .nullable()
        .describe("HTTPS photo URL of the signed-in member. Null when LinkedIn has none."),
      publicIdentifier: z
        .string()
        .trim()
        .min(1)
        .max(LINKEDIN_HANDLE_MAX_LENGTH)
        .describe("LinkedIn public handle of the signed-in member"),
      status: z.literal("signed_in").describe("A member is signed in"),
    })
    .meta({ title: "BridgeSessionSignedIn" }),
  z
    .object({
      status: z.literal("signed_out").describe("No member is signed in"),
    })
    .meta({ title: "BridgeSessionSignedOut" }),
  z
    .object({
      status: z.literal("challenge").describe("LinkedIn is asking the member to verify"),
    })
    .meta({ title: "BridgeSessionChallenge" }),
  z
    .object({
      status: z.literal("restricted").describe("LinkedIn has restricted this session"),
    })
    .meta({ title: "BridgeSessionRestricted" }),
]) satisfies z.ZodType<BridgeSessionResult>;

const bridgeBaselineResultSchema = z
  .strictObject({
    recentUrns: bridgeRecentUrnsSchema,
    watermarkMs: z
      .number()
      .int()
      .nonnegative()
      .nullable()
      .describe("Watermark to store, in epoch milliseconds. Null when the page was empty."),
  })
  .meta({ title: "BridgeBaselineResult" }) satisfies z.ZodType<BridgeBaselineResult>;

const bridgeDiscoverResultSchema = z
  .object({
    connections: z
      .array(linkedInConnectionItemSchema)
      .max(BRIDGE_DISCOVER_CONNECTIONS_MAX)
      .describe("Connections newer than the watermark"),
    recentUrns: bridgeRecentUrnsSchema,
    stopReason: z
      .enum(BRIDGE_DISCOVER_STOP_VALUES)
      .describe(
        "Why discovery stopped: the watermark, the page cap, the end of the list, a throttle, or a login wall",
      ),
    watermarkMs: z
      .number()
      .int()
      .nonnegative()
      .nullable()
      .describe(
        "Watermark to store after this scan, in epoch milliseconds. Null when the list was empty and none was passed.",
      ),
  })
  .meta({ title: "BridgeDiscoverResult" }) satisfies z.ZodType<BridgeDiscoverResult>;

const bridgeEnrichResultSchema = linkedInEnrichmentSchema;

const bridgeProtocolErrorSchema = z
  .object({
    code: z.enum(BRIDGE_PROTOCOL_ERROR_CODES).describe("Why this op failed"),
    message: z
      .string()
      .min(1)
      .max(BRIDGE_ERROR_MESSAGE_MAX_LENGTH)
      .describe("Short explanation of the failure"),
  })
  .meta({ title: "BridgeProtocolError" }) satisfies z.ZodType<BridgeProtocolError>;

const bridgeReplySchema = z.xor([
  bridgeEnvelopeSchema
    .extend({
      ok: z.literal(true).describe("The op succeeded"),
      result: bridgeSessionResultSchema.describe("Session result"),
    })
    .meta({ title: "BridgeReplySession" }),
  bridgeEnvelopeSchema
    .extend({
      ok: z.literal(true).describe("The op succeeded"),
      result: bridgeDiscoverResultSchema.describe("Discover result"),
    })
    .meta({ title: "BridgeReplyDiscover" }),
  bridgeEnvelopeSchema
    .extend({
      ok: z.literal(true).describe("The op succeeded"),
      result: bridgeBaselineResultSchema.describe("Baseline result"),
    })
    .meta({ title: "BridgeReplyBaseline" }),
  bridgeEnvelopeSchema
    .extend({
      ok: z.literal(true).describe("The op succeeded"),
      result: bridgeEnrichResultSchema.describe("Enrich result"),
    })
    .meta({ title: "BridgeReplyEnrich" }),
  bridgeEnvelopeSchema
    .extend({
      error: bridgeProtocolErrorSchema.describe("Why the op failed"),
      ok: z.literal(false).describe("The op failed"),
    })
    .meta({ title: "BridgeReplyError" }),
]) satisfies z.ZodType<BridgeReply>;

export type { BridgeDispatch } from "#bridge/dispatch-schema.js";
export { bridgeDispatchSchema } from "#bridge/dispatch-schema.js";
export {
  BRIDGE_DISCOVER_CONNECTIONS_MAX,
  BRIDGE_DISPLAY_NAME_MAX_LENGTH,
  BRIDGE_ERROR_MESSAGE_MAX_LENGTH,
  BRIDGE_PROTOCOL_ERROR_CODES,
  BRIDGE_RECENT_URN_MAX_LENGTH,
  BRIDGE_RECENT_URNS_MAX,
  BRIDGE_REQUEST_ID_MAX_LENGTH,
} from "#bridge/limits.js";
export type {
  BridgeBaselineResult,
  BridgeDiscoverResult,
  BridgeEnrichResult,
  BridgeProtocolError,
  BridgeProtocolErrorCode,
  BridgeReply,
  BridgeSessionResult,
};
export {
  bridgeBaselineResultSchema,
  bridgeDiscoverResultSchema,
  bridgeEnrichResultSchema,
  bridgeProtocolErrorSchema,
  bridgeReplySchema,
  bridgeSessionResultSchema,
};
