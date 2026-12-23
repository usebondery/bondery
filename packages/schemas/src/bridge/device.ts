import { z } from "zod";
import {
  type BridgeConnectorStatus,
  bridgeConnectorStatusSchema,
} from "#bridge/connector-status.js";
import {
  BRIDGE_DEVICE_NAME_MAX_LENGTH,
  BRIDGE_ERROR_CODE_MAX_LENGTH,
  type BridgeRunStatus,
  type BridgeTrigger,
  bridgeConnectorSchema,
  bridgeRunStatusSchema,
  bridgeTriggerSchema,
} from "#bridge/run.js";
import { createdAtSchema } from "#entities/_shared/schema.js";

const BRIDGE_ACCOUNT_LABEL_MAX_LENGTH = 120;
const BRIDGE_ACCOUNT_REF_MAX_LENGTH = 100;
const BRIDGE_APP_VERSION_MAX_LENGTH = 64;

const BRIDGE_PLATFORM_VALUES = ["macos", "windows"] as const;

type BridgePlatform = (typeof BRIDGE_PLATFORM_VALUES)[number];

interface BridgeDevice {
  appVersion: string;
  id: string;
  installId: string;
  lastSeenAt: string;
  name: string;
  platform: BridgePlatform;
  signedOutAt: string | null;
}

interface BridgeRegisterDeviceRequest {
  appVersion: string;
  installId: string;
  name: string;
  platform: BridgePlatform;
}

interface BridgeRegisterDeviceResponse {
  device: BridgeDevice;
}

interface BridgeHeartbeatConnector {
  accountLabel: string | null;
  /** LinkedIn public id. The Bridge sends it. No response returns it. */
  accountRef: string | null;
  connector: "linkedin";
  status: BridgeConnectorStatus;
}

interface BridgeHeartbeatRequest {
  appVersion: string;
  connectors: BridgeHeartbeatConnector[];
}

interface BridgeConnectorSchedule {
  lastRunDeviceName: string | null;
  lastRunStartedAt: string | null;
  nextAllowedAt: string;
}

interface BridgeHeartbeatResponse {
  connectors: {
    linkedin: BridgeConnectorSchedule;
  };
  device: BridgeDevice;
}

interface BridgeDeviceConnectorListItem {
  accountLabel: string | null;
  connector: "linkedin";
  nextRunAt: string | null;
  status: BridgeConnectorStatus;
}

interface BridgeDeviceLastRun {
  errorCode: string | null;
  finishedAt: string | null;
  id: string;
  startedAt: string;
  status: BridgeRunStatus;
  trigger: BridgeTrigger;
}

interface BridgeDeviceListItem extends BridgeDevice {
  connectors: BridgeDeviceConnectorListItem[];
  lastRun: BridgeDeviceLastRun | null;
}

const bridgePlatformSchema = z
  .enum(BRIDGE_PLATFORM_VALUES)
  .describe("Operating system of this computer");

const bridgeDeviceNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(BRIDGE_DEVICE_NAME_MAX_LENGTH)
  .describe("Computer name. The user can rename it.");

const bridgeAppVersionSchema = z
  .string()
  .min(1)
  .max(BRIDGE_APP_VERSION_MAX_LENGTH)
  .describe("Bridge semver running on this computer");

const bridgeDeviceSchema = z
  .object({
    appVersion: bridgeAppVersionSchema,
    id: z.uuid().describe("Device identifier"),
    installId: z.uuid().describe("Install id the Bridge generated once"),
    lastSeenAt: createdAtSchema.describe("Last heartbeat from this computer"),
    name: bridgeDeviceNameSchema,
    platform: bridgePlatformSchema,
    signedOutAt: createdAtSchema
      .nullable()
      .describe("Time this computer was signed out. Null while it is active."),
  })
  .meta({ title: "BridgeDevice" }) satisfies z.ZodType<BridgeDevice>;

const bridgeRegisterDeviceRequestSchema = z.object({
  appVersion: bridgeAppVersionSchema,
  installId: z.uuid().describe("Install id the Bridge generated once"),
  name: bridgeDeviceNameSchema,
  platform: bridgePlatformSchema,
}) satisfies z.ZodType<BridgeRegisterDeviceRequest>;

const bridgeRegisterDeviceResponseSchema = z.object({
  device: bridgeDeviceSchema.describe("Registered computer"),
}) satisfies z.ZodType<BridgeRegisterDeviceResponse>;

const bridgeHeartbeatConnectorSchema = z
  .object({
    accountLabel: z
      .string()
      .trim()
      .min(1)
      .max(BRIDGE_ACCOUNT_LABEL_MAX_LENGTH)
      .nullable()
      .describe("Display name of the connected account. Null when none is connected."),
    accountRef: z
      .string()
      .trim()
      .min(1)
      .max(BRIDGE_ACCOUNT_REF_MAX_LENGTH)
      .nullable()
      .describe("Provider account id. Stored to detect a reconnect. Never returned."),
    connector: bridgeConnectorSchema,
    status: bridgeConnectorStatusSchema,
  })
  .meta({ title: "BridgeHeartbeatConnector" }) satisfies z.ZodType<BridgeHeartbeatConnector>;

const bridgeHeartbeatRequestSchema = z.object({
  appVersion: bridgeAppVersionSchema,
  connectors: z
    .array(bridgeHeartbeatConnectorSchema)
    .describe("Connector states this computer is reporting"),
}) satisfies z.ZodType<BridgeHeartbeatRequest>;

const bridgeConnectorScheduleSchema = z
  .object({
    lastRunDeviceName: z
      .string()
      .min(1)
      .max(BRIDGE_DEVICE_NAME_MAX_LENGTH)
      .nullable()
      .describe("Computer that started the last run. Null before the first run."),
    lastRunStartedAt: createdAtSchema
      .nullable()
      .describe("Start time of the last run. Null before the first run."),
    nextAllowedAt: createdAtSchema.describe("Earliest time the next run may start"),
  })
  .meta({ title: "BridgeConnectorSchedule" }) satisfies z.ZodType<BridgeConnectorSchedule>;

const bridgeHeartbeatResponseSchema = z.object({
  connectors: z
    .object({
      linkedin: bridgeConnectorScheduleSchema.describe("When LinkedIn sync may run again"),
    })
    .meta({ title: "BridgeHeartbeatConnectors" })
    .describe("Next-run window for each connector"),
  device: bridgeDeviceSchema.describe("This computer"),
}) satisfies z.ZodType<BridgeHeartbeatResponse>;

const bridgeDeviceConnectorListItemSchema = z
  .strictObject({
    accountLabel: z
      .string()
      .min(1)
      .max(BRIDGE_ACCOUNT_LABEL_MAX_LENGTH)
      .nullable()
      .describe("Display name of the connected account. Null when none is connected."),
    connector: bridgeConnectorSchema,
    nextRunAt: createdAtSchema.nullable().describe("Next time this connector may run"),
    status: bridgeConnectorStatusSchema,
  })
  .meta({
    title: "BridgeDeviceConnectorListItem",
  }) satisfies z.ZodType<BridgeDeviceConnectorListItem>;

const bridgeDeviceLastRunSchema = z
  .object({
    errorCode: z
      .string()
      .min(1)
      .max(BRIDGE_ERROR_CODE_MAX_LENGTH)
      .nullable()
      .describe("Machine-readable failure code. Null when the run has no error."),
    finishedAt: createdAtSchema.nullable().describe("Time the run closed. Null while it is open."),
    id: z.uuid().describe("Run identifier"),
    startedAt: createdAtSchema.describe("Time the server opened this run"),
    status: bridgeRunStatusSchema,
    trigger: bridgeTriggerSchema,
  })
  .meta({ title: "BridgeDeviceLastRun" }) satisfies z.ZodType<BridgeDeviceLastRun>;

const bridgeDeviceListItemSchema = bridgeDeviceSchema.extend({
  connectors: z
    .array(bridgeDeviceConnectorListItemSchema)
    .describe("Connectors on this computer. The provider account id is omitted."),
  lastRun: bridgeDeviceLastRunSchema
    .nullable()
    .describe("Newest run on this computer. Null when none."),
}) satisfies z.ZodType<BridgeDeviceListItem>;

const bridgeDeviceResponseSchema = z.object({
  device: bridgeDeviceSchema.describe("This computer"),
});

const bridgeRenameDeviceRequestSchema = z.object({
  name: bridgeDeviceNameSchema,
}) satisfies z.ZodType<{ name: string }>;

const bridgeDeviceListResponseSchema = z.object({
  devices: z
    .array(bridgeDeviceListItemSchema)
    .describe("Computers registered for this account. The provider account id is omitted."),
});

export type {
  BridgeDevice,
  BridgeDeviceConnectorListItem,
  BridgeDeviceListItem,
  BridgeHeartbeatRequest,
  BridgeHeartbeatResponse,
  BridgePlatform,
  BridgeRegisterDeviceRequest,
  BridgeRegisterDeviceResponse,
};
export {
  BRIDGE_ACCOUNT_LABEL_MAX_LENGTH,
  BRIDGE_ACCOUNT_REF_MAX_LENGTH,
  BRIDGE_APP_VERSION_MAX_LENGTH,
  bridgeDeviceListItemSchema,
  bridgeDeviceListResponseSchema,
  bridgeDeviceResponseSchema,
  bridgeHeartbeatRequestSchema,
  bridgeHeartbeatResponseSchema,
  bridgeRegisterDeviceRequestSchema,
  bridgeRegisterDeviceResponseSchema,
  bridgeRenameDeviceRequestSchema,
};
