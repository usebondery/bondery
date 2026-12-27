/** Request and response schemas of the Bridge routes, with their OpenAPI examples. */

import {
  bridgeEnrichmentCandidatesResponseSchema,
  bridgeHeartbeatRequestSchema,
  bridgeHeartbeatResponseSchema,
  bridgeRegisterDeviceRequestSchema,
  bridgeRegisterDeviceResponseSchema,
  bridgeRunEnrichmentFailureRequestSchema,
  bridgeRunEnrichmentRequestSchema,
  bridgeRunFinishRequestSchema,
  bridgeRunLeaseRequestSchema,
  bridgeRunLeaseResponseSchema,
  bridgeRunResponseSchema,
  bridgeSyncedPeopleResponseSchema,
  linkedInConnectionsBatchRequestSchema,
} from "@bondery/schemas/bridge";
import { z } from "zod";

const AT = "2026-12-14T08:00:00.000Z";
const DEVICE_ID = "11111111-1111-4111-8111-111111111111";
const INSTALL_ID = "22222222-2222-4222-8222-222222222222";
const RUN_ID = "33333333-3333-4333-8333-333333333333";

const registerBodySchema = bridgeRegisterDeviceRequestSchema.meta({
  example: {
    appVersion: "0.1.0",
    installId: INSTALL_ID,
    name: "Studio Mac",
    platform: "macos",
  },
});

const registerResponseSchema = bridgeRegisterDeviceResponseSchema.meta({
  example: {
    device: {
      appVersion: "0.1.0",
      id: DEVICE_ID,
      installId: INSTALL_ID,
      lastSeenAt: AT,
      name: "Studio Mac",
      platform: "macos",
      signedOutAt: null,
    },
  },
});

const heartbeatBodySchema = bridgeHeartbeatRequestSchema.meta({
  example: {
    appVersion: "0.1.0",
    connectors: [
      {
        accountLabel: "Casey Quinn",
        accountRef: "casey-quinn",
        connector: "linkedin",
        status: "watching",
      },
    ],
  },
});

const heartbeatResponseSchema = bridgeHeartbeatResponseSchema.meta({
  example: {
    connectors: {
      linkedin: {
        lastRunDeviceName: null,
        lastRunStartedAt: null,
        nextAllowedAt: AT,
      },
    },
    device: {
      appVersion: "0.1.0",
      id: DEVICE_ID,
      installId: INSTALL_ID,
      lastSeenAt: AT,
      name: "Studio Mac",
      platform: "macos",
      signedOutAt: null,
    },
  },
});

const leaseBodySchema = bridgeRunLeaseRequestSchema.meta({
  example: { connector: "linkedin", trigger: "schedule" },
});

const leaseResponseSchema = bridgeRunLeaseResponseSchema.meta({
  example: {
    run: {
      connector: "linkedin",
      deviceId: DEVICE_ID,
      id: RUN_ID,
      startedAt: AT,
      status: "running",
      trigger: "schedule",
    },
  },
});

const finishBodySchema = bridgeRunFinishRequestSchema.meta({
  example: { errorCode: null, status: "ok" },
});

const finishResponseSchema = bridgeRunResponseSchema.meta({
  example: {
    run: {
      connector: "linkedin",
      deviceId: DEVICE_ID,
      discovered: 0,
      enriched: 0,
      errorCode: null,
      failed: 0,
      finishedAt: AT,
      id: RUN_ID,
      imported: 0,
      startedAt: AT,
      status: "ok",
      trigger: "schedule",
    },
  },
});

const ingestRunExample = {
  connector: "linkedin",
  deviceId: DEVICE_ID,
  discovered: 1,
  enriched: 0,
  errorCode: null,
  failed: 0,
  finishedAt: null,
  id: RUN_ID,
  imported: 1,
  startedAt: AT,
  status: "running",
  trigger: "schedule",
} as const;

const connectionsResponseSchema = bridgeRunResponseSchema.meta({
  example: { run: ingestRunExample },
});

const enrichmentResponseSchema = bridgeRunResponseSchema.meta({
  example: { run: { ...ingestRunExample, enriched: 1 } },
});

const candidatesResponseSchema = bridgeEnrichmentCandidatesResponseSchema.meta({
  example: { handles: ["casey-quinn", "jordan-blake"] },
});

const enrichmentFailureBodySchema = bridgeRunEnrichmentFailureRequestSchema.meta({
  example: { handle: "casey-quinn" },
});

const enrichmentFailureResponseSchema = bridgeRunResponseSchema.meta({
  example: { run: { ...ingestRunExample, failed: 1 } },
});

const syncedPeopleResponseSchema = bridgeSyncedPeopleResponseSchema.meta({
  example: {
    pagination: {
      hasMore: false,
      limit: 50,
      offset: 0,
      search: null,
      sort: "syncedAtDesc",
      totalCount: 1,
    },
    people: [
      {
        added: true,
        avatar: null,
        firstName: "Casey",
        headline: "Keeps the studio calendar",
        id: "44444444-4444-4444-8444-444444444444",
        lastName: "Quinn",
        profile: "saved",
        syncedAt: AT,
      },
    ],
  },
});

const runParamsSchema = z.object({
  id: z.uuid().describe("Run identifier"),
});

const connectionsBodySchema = linkedInConnectionsBatchRequestSchema.meta({
  example: {
    connections: [
      {
        connectedAt: AT,
        firstName: "Casey",
        handle: "casey-quinn",
        headline: "Keeps the studio calendar",
        lastName: "Quinn",
        photoUrl: null,
      },
    ],
  },
});

const enrichmentBodySchema = bridgeRunEnrichmentRequestSchema.meta({
  example: {
    enrichment: {
      completeness: 1,
      firstName: "Casey",
      linkedinBio: "Keeps the studio calendar",
      sections: {
        bio: "ok",
        education: "empty",
        identity: "ok",
        location: "empty",
        workHistory: "empty",
      },
    },
    handle: "casey-quinn",
  },
});

export {
  candidatesResponseSchema,
  connectionsBodySchema,
  connectionsResponseSchema,
  enrichmentBodySchema,
  enrichmentFailureBodySchema,
  enrichmentFailureResponseSchema,
  enrichmentResponseSchema,
  finishBodySchema,
  finishResponseSchema,
  heartbeatBodySchema,
  heartbeatResponseSchema,
  leaseBodySchema,
  leaseResponseSchema,
  registerBodySchema,
  registerResponseSchema,
  runParamsSchema,
  syncedPeopleResponseSchema,
};
