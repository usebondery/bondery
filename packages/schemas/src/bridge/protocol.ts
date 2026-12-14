import { z } from "zod";
import type { LinkedInConnectionItem, LinkedInEnrichment } from "./linkedin.js";
import {
  LINKEDIN_HANDLE_MAX_LENGTH,
  linkedInConnectionItemSchema,
  linkedInEnrichmentSchema,
} from "./linkedin.js";

/**
 * Errors a connector reply may carry.
 * The hyphenated codes match `SectionErrorCode` in `@bondery/connectors`.
 * `auth_required` and `throttled` are included for the run machine.
 * `throttled` is already a section code. `auth_required` is the extra member.
 * Schemas do not import `@bondery/connectors`. A type check in that package
 * fails the build when the two lists drift.
 */
const BRIDGE_PROTOCOL_ERROR_CODES = [
  "auth-required",
  "auth_required",
  "network",
  "parse-failed",
  "section-absent",
  "selector-miss",
  "throttled",
  "timeout",
  "unknown",
] as const;

const BRIDGE_PROTOCOL_VERSION = 1;
const BRIDGE_REQUEST_ID_MAX_LENGTH = 80;
const BRIDGE_ERROR_MESSAGE_MAX_LENGTH = 500;
const BRIDGE_RECENT_URN_MAX_LENGTH = 200;
const BRIDGE_RECENT_URNS_MAX = 500;
const BRIDGE_DISPLAY_NAME_MAX_LENGTH = 120;
const BRIDGE_DISCOVER_CONNECTIONS_MAX = 500;

const BRIDGE_DISCOVER_STOP_VALUES = ["end", "page_cap", "watermark"] as const;

type BridgeProtocolErrorCode = (typeof BRIDGE_PROTOCOL_ERROR_CODES)[number];
type BridgeDiscoverStop = (typeof BRIDGE_DISCOVER_STOP_VALUES)[number];

interface BridgeSessionArgs {
  [key: string]: never;
}

interface BridgeBaselineArgs {
  [key: string]: never;
}

interface BridgeDiscoverArgs {
  recentUrns: string[];
  watermarkMs: number | null;
}

interface BridgeEnrichArgs {
  handle: string;
}

interface BridgeDispatchSession {
  args: BridgeSessionArgs;
  op: "session";
  requestId: string;
  runId: string;
  v: 1;
}

interface BridgeDispatchBaseline {
  args: BridgeBaselineArgs;
  op: "baseline";
  requestId: string;
  runId: string;
  v: 1;
}

interface BridgeDispatchDiscover {
  args: BridgeDiscoverArgs;
  op: "discover";
  requestId: string;
  runId: string;
  v: 1;
}

interface BridgeDispatchEnrich {
  args: BridgeEnrichArgs;
  op: "enrich";
  requestId: string;
  runId: string;
  v: 1;
}

type BridgeDispatch =
  | BridgeDispatchBaseline
  | BridgeDispatchDiscover
  | BridgeDispatchEnrich
  | BridgeDispatchSession;

interface BridgeSessionSignedIn {
  displayName: string;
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
  stoppedBecause: BridgeDiscoverStop;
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

const bridgeRequestIdSchema = z
  .string()
  .min(1)
  .max(BRIDGE_REQUEST_ID_MAX_LENGTH)
  .describe("Id of this dispatch. The reply copies it.");

const bridgeRunIdSchema = z.uuid().describe("Run id. The reply copies it.");

const bridgeProtocolVersionSchema = z.literal(BRIDGE_PROTOCOL_VERSION).describe("Envelope version");

const bridgeEnvelopeSchema = z.object({
  requestId: bridgeRequestIdSchema,
  runId: bridgeRunIdSchema,
  v: bridgeProtocolVersionSchema,
});

const bridgeRecentUrnsSchema = z
  .array(z.string().min(1).max(BRIDGE_RECENT_URN_MAX_LENGTH))
  .max(BRIDGE_RECENT_URNS_MAX)
  .describe("LinkedIn URNs already seen for this account");

const bridgeSessionArgsSchema = z.object({}).describe("Session takes no arguments");

const bridgeBaselineArgsSchema = z.object({}).describe("Baseline takes no arguments");

const bridgeDiscoverArgsSchema = z.object({
  recentUrns: bridgeRecentUrnsSchema,
  watermarkMs: z
    .number()
    .int()
    .nonnegative()
    .nullable()
    .describe("Stop paging at this createdAt time, in epoch milliseconds. Null on a cold run."),
}) satisfies z.ZodType<BridgeDiscoverArgs>;

const bridgeEnrichArgsSchema = z.object({
  handle: z
    .string()
    .trim()
    .min(1)
    .max(LINKEDIN_HANDLE_MAX_LENGTH)
    .describe("LinkedIn handle to enrich"),
}) satisfies z.ZodType<BridgeEnrichArgs>;

const bridgeDispatchSchema = z.discriminatedUnion("op", [
  bridgeEnvelopeSchema.extend({
    args: bridgeSessionArgsSchema,
    op: z.literal("session").describe("Read whether the LinkedIn session is signed in"),
  }),
  bridgeEnvelopeSchema.extend({
    args: bridgeBaselineArgsSchema,
    op: z.literal("baseline").describe("Read one page and set the watermark. Import nothing."),
  }),
  bridgeEnvelopeSchema.extend({
    args: bridgeDiscoverArgsSchema.describe("Watermark and URNs already seen"),
    op: z.literal("discover").describe("Find connections newer than the watermark"),
  }),
  bridgeEnvelopeSchema.extend({
    args: bridgeEnrichArgsSchema.describe("Profile to read"),
    op: z.literal("enrich").describe("Read one LinkedIn profile"),
  }),
]) satisfies z.ZodType<BridgeDispatch>;

const bridgeSessionResultSchema = z.discriminatedUnion("status", [
  z.object({
    displayName: z
      .string()
      .min(1)
      .max(BRIDGE_DISPLAY_NAME_MAX_LENGTH)
      .describe("Name LinkedIn shows for the signed-in member"),
    status: z.literal("signed_in").describe("A member is signed in"),
  }),
  z.object({
    status: z.literal("signed_out").describe("No member is signed in"),
  }),
  z.object({
    status: z.literal("challenge").describe("LinkedIn is asking the member to verify"),
  }),
  z.object({
    status: z.literal("restricted").describe("LinkedIn has restricted this session"),
  }),
]) satisfies z.ZodType<BridgeSessionResult>;

const bridgeBaselineResultSchema = z.object({
  recentUrns: bridgeRecentUrnsSchema,
  watermarkMs: z
    .number()
    .int()
    .nonnegative()
    .nullable()
    .describe("Watermark to store, in epoch milliseconds. Null when the page was empty."),
}) satisfies z.ZodType<BridgeBaselineResult>;

const bridgeDiscoverResultSchema = z.object({
  connections: z
    .array(linkedInConnectionItemSchema)
    .max(BRIDGE_DISCOVER_CONNECTIONS_MAX)
    .describe("Connections newer than the watermark"),
  stoppedBecause: z
    .enum(BRIDGE_DISCOVER_STOP_VALUES)
    .describe("Why discovery stopped: watermark, page cap, or the end of the list"),
}) satisfies z.ZodType<BridgeDiscoverResult>;

const bridgeEnrichResultSchema = linkedInEnrichmentSchema;

const bridgeProtocolErrorSchema = z.object({
  code: z.enum(BRIDGE_PROTOCOL_ERROR_CODES).describe("Why this op failed"),
  message: z
    .string()
    .min(1)
    .max(BRIDGE_ERROR_MESSAGE_MAX_LENGTH)
    .describe("Short explanation of the failure"),
}) satisfies z.ZodType<BridgeProtocolError>;

const bridgeReplySchema = z.union([
  bridgeEnvelopeSchema.extend({
    ok: z.literal(true).describe("The op succeeded"),
    result: bridgeSessionResultSchema.describe("Session result"),
  }),
  bridgeEnvelopeSchema.extend({
    ok: z.literal(true).describe("The op succeeded"),
    result: bridgeBaselineResultSchema.describe("Baseline result"),
  }),
  bridgeEnvelopeSchema.extend({
    ok: z.literal(true).describe("The op succeeded"),
    result: bridgeDiscoverResultSchema.describe("Discover result"),
  }),
  bridgeEnvelopeSchema.extend({
    ok: z.literal(true).describe("The op succeeded"),
    result: bridgeEnrichResultSchema.describe("Enrich result"),
  }),
  bridgeEnvelopeSchema.extend({
    error: bridgeProtocolErrorSchema.describe("Why the op failed"),
    ok: z.literal(false).describe("The op failed"),
  }),
]) satisfies z.ZodType<BridgeReply>;

export type {
  BridgeBaselineResult,
  BridgeDiscoverResult,
  BridgeDispatch,
  BridgeEnrichResult,
  BridgeProtocolError,
  BridgeProtocolErrorCode,
  BridgeReply,
  BridgeSessionResult,
};
export {
  BRIDGE_DISCOVER_CONNECTIONS_MAX,
  BRIDGE_DISPLAY_NAME_MAX_LENGTH,
  BRIDGE_ERROR_MESSAGE_MAX_LENGTH,
  BRIDGE_PROTOCOL_ERROR_CODES,
  BRIDGE_RECENT_URN_MAX_LENGTH,
  BRIDGE_RECENT_URNS_MAX,
  BRIDGE_REQUEST_ID_MAX_LENGTH,
  bridgeBaselineResultSchema,
  bridgeDiscoverResultSchema,
  bridgeDispatchSchema,
  bridgeEnrichResultSchema,
  bridgeProtocolErrorSchema,
  bridgeReplySchema,
  bridgeSessionResultSchema,
};
