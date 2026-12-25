import { z } from "zod";
import { createdAtSchema, makePaginatedListResponseSchema } from "#entities/_shared/schema.js";
import { paginationQuerySchema } from "#http/schema.js";

const BRIDGE_DEVICE_NAME_MAX_LENGTH = 80;
const BRIDGE_ERROR_CODE_MAX_LENGTH = 64;

const BRIDGE_RUN_STATUS_VALUES = [
  "abandoned",
  "auth_required",
  "failed",
  "ok",
  "partial",
  "running",
  "throttled",
] as const;

const BRIDGE_RUN_FINISH_STATUS_VALUES = [
  "auth_required",
  "failed",
  "ok",
  "partial",
  "throttled",
] as const;

const BRIDGE_TRIGGER_VALUES = ["catch_up", "manual", "schedule"] as const;

const BRIDGE_CONNECTOR_VALUES = ["linkedin"] as const;

type BridgeConnector = (typeof BRIDGE_CONNECTOR_VALUES)[number];
type BridgeRunFinishStatus = (typeof BRIDGE_RUN_FINISH_STATUS_VALUES)[number];
type BridgeRunStatus = (typeof BRIDGE_RUN_STATUS_VALUES)[number];
type BridgeTrigger = (typeof BRIDGE_TRIGGER_VALUES)[number];

interface BridgeRunCounts {
  discovered: number;
  enriched: number;
  failed: number;
  imported: number;
}

interface BridgeRunLeaseRequest {
  connector: BridgeConnector;
  trigger: BridgeTrigger;
}

interface BridgeRunLeaseResponse {
  run: {
    connector: BridgeConnector;
    deviceId: string;
    id: string;
    startedAt: string;
    status: "running";
    trigger: BridgeTrigger;
  };
}

interface BridgeRunFinishRequest {
  errorCode: string | null;
  status: BridgeRunFinishStatus;
}

interface BridgeRunTooSoonDetails {
  lastRunDeviceName: string;
  lastRunStartedAt: string;
  nextAllowedAt: string;
}

interface BridgeRunTooSoonBody {
  error: {
    code: "bridge_run_too_soon";
    details: BridgeRunTooSoonDetails;
  };
}

interface BridgeRunListItem extends BridgeRunCounts {
  connector: BridgeConnector;
  deviceId: string;
  errorCode: string | null;
  finishedAt: string | null;
  id: string;
  startedAt: string;
  status: BridgeRunStatus;
  trigger: BridgeTrigger;
}

const bridgeConnectorSchema = z
  .enum(BRIDGE_CONNECTOR_VALUES)
  .describe("Connector this run belongs to");

const bridgeRunStatusSchema = z
  .enum(BRIDGE_RUN_STATUS_VALUES)
  .describe("Server-owned outcome of a Bridge run");

const bridgeRunFinishStatusSchema = z
  .enum(BRIDGE_RUN_FINISH_STATUS_VALUES)
  .describe("Outcome the Bridge reports when it closes a run");

const bridgeTriggerSchema = z
  .enum(BRIDGE_TRIGGER_VALUES)
  .describe("Why the Bridge asked for this run");

const countSchema = (description: string) => z.number().int().nonnegative().describe(description);

const bridgeRunLeaseRequestSchema = z.object({
  connector: bridgeConnectorSchema,
  trigger: bridgeTriggerSchema,
}) satisfies z.ZodType<BridgeRunLeaseRequest>;

const bridgeRunLeaseResponseSchema = z.object({
  run: z
    .object({
      connector: bridgeConnectorSchema,
      deviceId: z.uuid().describe("Device that holds this run"),
      id: z.uuid().describe("Run identifier"),
      startedAt: createdAtSchema.describe("Time the server opened this run"),
      status: z.literal("running").describe("A leased run is running"),
      trigger: bridgeTriggerSchema,
    })
    .meta({ title: "BridgeRunLease" })
    .describe("Run the server leased to this device"),
}) satisfies z.ZodType<BridgeRunLeaseResponse>;

const bridgeRunFinishRequestSchema = z.strictObject({
  errorCode: z
    .string()
    .min(1)
    .max(BRIDGE_ERROR_CODE_MAX_LENGTH)
    .nullable()
    .describe("Machine-readable failure code. Null when the run has no error."),
  status: bridgeRunFinishStatusSchema,
}) satisfies z.ZodType<BridgeRunFinishRequest>;

const bridgeRunTooSoonDetailsSchema = z
  .strictObject({
    lastRunDeviceName: z
      .string()
      .min(1)
      .max(BRIDGE_DEVICE_NAME_MAX_LENGTH)
      .describe("Computer that started the last run"),
    lastRunStartedAt: createdAtSchema.describe("Start time of the last run"),
    nextAllowedAt: createdAtSchema.describe("Earliest time the next run may start"),
  })
  .meta({ title: "BridgeRunTooSoonDetails" }) satisfies z.ZodType<BridgeRunTooSoonDetails>;

/** The server sends the shared error envelope, so `error` also has `message`, `doc_url` and others. */
const bridgeRunTooSoonBodySchema = z.object({
  error: z
    .looseObject({
      code: z.literal("bridge_run_too_soon").describe("Machine-readable error code"),
      details: bridgeRunTooSoonDetailsSchema.describe(
        "When the next run is allowed, and which computer holds the window",
      ),
    })
    .meta({ title: "BridgeRunTooSoonError" })
    .describe("Error payload"),
}) satisfies z.ZodType<BridgeRunTooSoonBody>;

const bridgeRunListItemSchema = z
  .object({
    connector: bridgeConnectorSchema,
    deviceId: z.uuid().describe("Device that ran this sync"),
    discovered: countSchema("Connections the run found"),
    enriched: countSchema("Profiles the run enriched"),
    errorCode: z
      .string()
      .min(1)
      .max(BRIDGE_ERROR_CODE_MAX_LENGTH)
      .nullable()
      .describe("Machine-readable failure code. Null when the run has no error."),
    failed: countSchema("Items the run failed to write"),
    finishedAt: createdAtSchema.nullable().describe("Time the run closed. Null while it is open."),
    id: z.uuid().describe("Run identifier"),
    imported: countSchema("Connections the run imported"),
    startedAt: createdAtSchema.describe("Time the server opened this run"),
    status: bridgeRunStatusSchema,
    trigger: bridgeTriggerSchema,
  })
  .meta({ title: "BridgeRunListItem" }) satisfies z.ZodType<BridgeRunListItem>;

const bridgeRunResponseSchema = z.object({
  run: bridgeRunListItemSchema.describe("Run, including the counts the server stored"),
});

const bridgeRunListQuerySchema = paginationQuerySchema
  .extend({
    connector: bridgeConnectorSchema.optional().describe("Limit the list to one connector"),
    device_id: z.uuid().optional().describe("Limit the list to one computer"),
  })
  .describe("Filters and offset page for Bridge run history");

const bridgeRunListResponseSchema = makePaginatedListResponseSchema(
  "runs",
  bridgeRunListItemSchema,
);

export type {
  BridgeConnector,
  BridgeRunFinishRequest,
  BridgeRunFinishStatus,
  BridgeRunLeaseRequest,
  BridgeRunLeaseResponse,
  BridgeRunListItem,
  BridgeRunStatus,
  BridgeRunTooSoonBody,
  BridgeRunTooSoonDetails,
  BridgeTrigger,
};
export {
  BRIDGE_DEVICE_NAME_MAX_LENGTH,
  BRIDGE_ERROR_CODE_MAX_LENGTH,
  bridgeConnectorSchema,
  bridgeRunFinishRequestSchema,
  bridgeRunFinishStatusSchema,
  bridgeRunLeaseRequestSchema,
  bridgeRunLeaseResponseSchema,
  bridgeRunListItemSchema,
  bridgeRunListQuerySchema,
  bridgeRunListResponseSchema,
  bridgeRunResponseSchema,
  bridgeRunStatusSchema,
  bridgeRunTooSoonBodySchema,
  bridgeRunTooSoonDetailsSchema,
  bridgeTriggerSchema,
};
