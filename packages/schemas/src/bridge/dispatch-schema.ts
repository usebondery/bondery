/**
 * Dispatch envelope only. The injected bundle imports this file.
 * It does not import the reply schemas, which pull the contact import graph.
 */

import { z } from "zod";
import {
  BRIDGE_PROTOCOL_VERSION,
  BRIDGE_RECENT_URN_MAX_LENGTH,
  BRIDGE_RECENT_URNS_MAX,
  BRIDGE_REQUEST_ID_MAX_LENGTH,
  LINKEDIN_HANDLE_MAX_LENGTH,
} from "#bridge/limits.js";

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

const bridgeSessionArgsSchema = z
  .object({})
  .describe("Session takes no arguments")
  .meta({ title: "BridgeSessionArgs" });

const bridgeBaselineArgsSchema = z
  .object({})
  .describe("Baseline takes no arguments")
  .meta({ title: "BridgeBaselineArgs" });

const bridgeDiscoverArgsSchema = z
  .object({
    recentUrns: bridgeRecentUrnsSchema,
    watermarkMs: z
      .number()
      .int()
      .nonnegative()
      .nullable()
      .describe("Stop paging at this createdAt time, in epoch milliseconds. Null on a cold run."),
  })
  .meta({ title: "BridgeDiscoverArgs" }) satisfies z.ZodType<BridgeDiscoverArgs>;

const bridgeEnrichArgsSchema = z
  .object({
    handle: z
      .string()
      .trim()
      .min(1)
      .max(LINKEDIN_HANDLE_MAX_LENGTH)
      .describe("LinkedIn handle to enrich"),
  })
  .meta({ title: "BridgeEnrichArgs" }) satisfies z.ZodType<BridgeEnrichArgs>;

const bridgeDispatchSchema = z.discriminatedUnion("op", [
  bridgeEnvelopeSchema
    .extend({
      args: bridgeSessionArgsSchema,
      op: z.literal("session").describe("Read whether the LinkedIn session is signed in"),
    })
    .meta({ title: "BridgeDispatchSession" }),
  bridgeEnvelopeSchema
    .extend({
      args: bridgeBaselineArgsSchema,
      op: z.literal("baseline").describe("Read one page and set the watermark. Import nothing."),
    })
    .meta({ title: "BridgeDispatchBaseline" }),
  bridgeEnvelopeSchema
    .extend({
      args: bridgeDiscoverArgsSchema.describe("Watermark and URNs already seen"),
      op: z.literal("discover").describe("Find connections newer than the watermark"),
    })
    .meta({ title: "BridgeDispatchDiscover" }),
  bridgeEnvelopeSchema
    .extend({
      args: bridgeEnrichArgsSchema.describe("Profile to read"),
      op: z.literal("enrich").describe("Read one LinkedIn profile"),
    })
    .meta({ title: "BridgeDispatchEnrich" }),
]) satisfies z.ZodType<BridgeDispatch>;

export type { BridgeDispatch };
export { bridgeDispatchSchema, bridgeEnvelopeSchema, bridgeRecentUrnsSchema };
