/**
 * Bridge device routes. Auth, client id, version floor, and device binding live in the bridge shell.
 */

import {
  bridgeHeartbeatRequestSchema,
  bridgeHeartbeatResponseSchema,
  bridgeRegisterDeviceRequestSchema,
  bridgeRegisterDeviceResponseSchema,
  bridgeRunFinishRequestSchema,
  bridgeRunLeaseRequestSchema,
  bridgeRunLeaseResponseSchema,
  bridgeRunListItemSchema,
} from "@bondery/schemas/bridge";
import {
  conflictResponse,
  noContentResponse,
  standardErrorResponses,
} from "@bondery/schemas/http/responses";
import type { FastifyZodOpenApiSchema } from "fastify-zod-openapi";
import { z } from "zod";
import { requireBridgeDeviceId } from "../../lib/bridge/device-header.js";
import {
  heartbeatBridgeDevice,
  registerBridgeDevice,
  uninstallBridgeDevice,
} from "../../lib/bridge/devices.js";
import { acquireBridgeRun, finishBridgeRun } from "../../lib/bridge/runs.js";
import { getAuth } from "../../lib/platform/auth/strategies.js";
import { unauthorized } from "../../lib/platform/errors/http-errors.js";
import type { AppRoutePlugin } from "../../lib/platform/fastify-types.js";
import { withCreatedResponse, withOkResponse } from "../../lib/platform/openapi/responses.js";
import { withDomainRoute } from "../../lib/platform/with-domain-route.js";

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

const finishResponseSchema = z
  .object({
    run: bridgeRunListItemSchema.describe("Closed run, including the counts the server stored"),
  })
  .meta({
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

const runParamsSchema = z.object({
  id: z.uuid().describe("Run identifier"),
});

function requireBridgeSession(request: Parameters<typeof getAuth>[0]): {
  clientId: string;
  sessionId: string;
  userId: string;
} {
  const { user } = getAuth(request);
  if (!user.clientId || !user.sessionId) {
    throw unauthorized("Unauthorized - Please log in", "auth_required");
  }
  return { clientId: user.clientId, sessionId: user.sessionId, userId: user.id };
}

export const bridgeDeviceRoutes: AppRoutePlugin = async (fastify) => {
  fastify.addHook("onRoute", (routeOptions) => {
    if (routeOptions.schema) {
      routeOptions.schema.tags = ["Bridge"];
    }
  });

  fastify.post(
    "/devices",
    {
      schema: {
        body: registerBodySchema,
        description:
          "Register this computer, or update the row when this install id already exists. A new token family clears a previous sign-out. Send `X-Bondery-Bridge-Version`. This route does not use `X-Bondery-Bridge-Device`.",
        response: {
          ...withCreatedResponse(registerResponseSchema, "Registered computer"),
          ...withOkResponse(registerResponseSchema, "Updated computer"),
        },
        summary: "Register a Bridge computer",
      } satisfies FastifyZodOpenApiSchema,
    },
    withDomainRoute({ body: registerBodySchema }, async (_ctx, { body, request }, reply) => {
      const session = requireBridgeSession(request);
      const result = await registerBridgeDevice({
        appVersion: body.appVersion,
        clientId: session.clientId,
        installId: body.installId,
        name: body.name,
        platform: body.platform,
        sessionId: session.sessionId,
        userId: session.userId,
      });
      if (result.created) {
        reply.code(201);
      }
      const response: { device: typeof result.device } = { device: result.device };
      return response;
    }),
  );

  fastify.patch(
    "/devices/current",
    {
      schema: {
        body: heartbeatBodySchema,
        description:
          "Record the app version and connector states for the computer in `X-Bondery-Bridge-Device`. The response says when LinkedIn may run again. `accountRef` is stored and is not returned.",
        response: withOkResponse(heartbeatResponseSchema, "Computer and LinkedIn window"),
        summary: "Send a Bridge heartbeat",
      } satisfies FastifyZodOpenApiSchema,
    },
    withDomainRoute({ body: heartbeatBodySchema }, async (_ctx, { body, request }) => {
      const { userId } = requireBridgeSession(request);
      return heartbeatBridgeDevice({
        appVersion: body.appVersion,
        connectors: body.connectors,
        deviceId: requireBridgeDeviceId(request),
        userId,
      });
    }),
  );

  fastify.delete(
    "/devices/current",
    {
      schema: {
        description:
          "Revoke the token family for the computer in `X-Bondery-Bridge-Device`, then delete that computer.",
        response: {
          ...noContentResponse,
          ...standardErrorResponses,
        },
        summary: "Remove a Bridge computer",
      } satisfies FastifyZodOpenApiSchema,
    },
    async (request, reply) => {
      const { userId } = requireBridgeSession(request);
      await uninstallBridgeDevice({
        deviceId: requireBridgeDeviceId(request),
        userId,
      });
      return reply.code(204).send(null);
    },
  );

  fastify.post(
    "/runs",
    {
      schema: {
        body: leaseBodySchema,
        description:
          "Open a run for one connector. One run may be active for a user and connector. A new run cannot start until 20 hours after the previous start. A running row older than 6 hours is closed as abandoned first.",
        response: {
          ...withCreatedResponse(leaseResponseSchema, "Leased run"),
          ...conflictResponse,
        },
        summary: "Start a Bridge run",
      } satisfies FastifyZodOpenApiSchema,
    },
    withDomainRoute({ body: leaseBodySchema }, async (_ctx, { body, request }, reply) => {
      const { userId } = requireBridgeSession(request);
      const result = await acquireBridgeRun({
        connector: body.connector,
        deviceId: requireBridgeDeviceId(request),
        trigger: body.trigger,
        userId,
      });
      reply.code(201);
      return result;
    }),
  );

  fastify.patch(
    "/runs/:id",
    {
      schema: {
        body: finishBodySchema,
        description:
          "Close a running run owned by the computer in `X-Bondery-Bridge-Device`. Send status and errorCode only. Counts stay on the server.",
        params: runParamsSchema,
        response: {
          ...withOkResponse(finishResponseSchema, "Closed run"),
          ...conflictResponse,
        },
        summary: "Finish a Bridge run",
      } satisfies FastifyZodOpenApiSchema,
    },
    withDomainRoute(
      { body: finishBodySchema, params: runParamsSchema },
      async (_ctx, { body, params, request }) => {
        const { userId } = requireBridgeSession(request);
        return finishBridgeRun({
          deviceId: requireBridgeDeviceId(request),
          errorCode: body.errorCode,
          runId: params.id,
          status: body.status,
          userId,
        });
      },
    ),
  );
};
