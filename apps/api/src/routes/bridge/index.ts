/**
 * Bridge device routes. Auth, client id, version floor, and device binding live in the bridge shell.
 */

import { bridgeSyncedPeopleQuerySchema } from "@bondery/schemas/bridge";
import {
  conflictResponse,
  noContentResponse,
  standardErrorResponses,
  unprocessableResponse,
} from "@bondery/schemas/http/responses";
import type { FastifyZodOpenApiSchema } from "fastify-zod-openapi";
import { requireBridgeDeviceId } from "../../lib/bridge/device-header.js";
import {
  heartbeatBridgeDevice,
  registerBridgeDevice,
  uninstallBridgeDevice,
} from "../../lib/bridge/devices.js";
import {
  ingestBridgeConnections,
  ingestBridgeEnrichment,
  listBridgeEnrichmentCandidates,
  recordBridgeEnrichmentFailure,
} from "../../lib/bridge/ingest.js";
import { signOutBridgeDevice } from "../../lib/bridge/manage.js";
import { acquireBridgeRun, finishBridgeRun } from "../../lib/bridge/runs.js";
import { listBridgeSyncedPeople } from "../../lib/bridge/synced-people.js";
import { parsePagination } from "../../lib/data/pagination.js";
import { getAuth } from "../../lib/platform/auth/strategies.js";
import { unauthorized } from "../../lib/platform/errors/http-errors.js";
import type { AppRoutePlugin } from "../../lib/platform/fastify-types.js";
import { withCreatedResponse, withOkResponse } from "../../lib/platform/openapi/responses.js";
import { ENRICH_TIER, IMPORT_TIER } from "../../lib/platform/rate-limit.js";
import { withDomainRoute } from "../../lib/platform/with-domain-route.js";
import { captureBridgeSyncRunComplete } from "../../services/analytics/bridge-run.js";
import {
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
} from "./schemas.js";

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
    "/devices/current/sign-out",
    {
      schema: {
        description:
          "Revoke the token family for the computer in `X-Bondery-Bridge-Device` and mark it signed out. The computer row stays, so the settings list still shows it. A second call gets 401 `bridge_device_signed_out`.",
        response: {
          ...noContentResponse,
          ...standardErrorResponses,
        },
        summary: "Sign out this Bridge computer",
      } satisfies FastifyZodOpenApiSchema,
    },
    async (request, reply) => {
      const { userId } = requireBridgeSession(request);
      await signOutBridgeDevice({ deviceId: requireBridgeDeviceId(request), userId });
      return reply.code(204).send(null);
    },
  );

  fastify.get(
    "/people",
    {
      schema: {
        description:
          "List the people that Bridge runs added or read for the signed-in user, on any of their computers. The newest record comes first. A run is kept for 90 days, and so is its part of this list. A deleted person is left out.",
        querystring: bridgeSyncedPeopleQuerySchema,
        response: withOkResponse(syncedPeopleResponseSchema, "Synced people"),
        summary: "List synced people",
      } satisfies FastifyZodOpenApiSchema,
    },
    withDomainRoute({ query: bridgeSyncedPeopleQuerySchema }, async (_ctx, { query, request }) => {
      const { userId } = requireBridgeSession(request);
      requireBridgeDeviceId(request);
      const { limit, offset } = parsePagination(query);
      return listBridgeSyncedPeople({ limit, offset, search: query.search, userId });
    }),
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
      async (ctx, { body, params, request }) => {
        const { userId } = requireBridgeSession(request);
        const result = await finishBridgeRun({
          deviceId: requireBridgeDeviceId(request),
          errorCode: body.errorCode,
          runId: params.id,
          status: body.status,
          userId,
        });
        await captureBridgeSyncRunComplete(ctx, result.run);
        return result;
      },
    ),
  );

  fastify.post(
    "/runs/:id/connections",
    {
      config: { rateLimit: IMPORT_TIER },
      schema: {
        body: connectionsBodySchema,
        description:
          "Import up to 100 LinkedIn connections into this open run. The run accepts 200 connections in total. Sending the same handle again does not change the run. A closed run is rejected.",
        params: runParamsSchema,
        response: {
          ...withOkResponse(connectionsResponseSchema, "Run after the connection write"),
          ...conflictResponse,
          ...unprocessableResponse,
        },
        summary: "Import Bridge connections",
      } satisfies FastifyZodOpenApiSchema,
    },
    withDomainRoute(
      { body: connectionsBodySchema, params: runParamsSchema },
      async (ctx, { body, params, request }) => {
        const { userId } = requireBridgeSession(request);
        return ingestBridgeConnections({
          connections: body.connections,
          ctx,
          deviceId: requireBridgeDeviceId(request),
          runId: params.id,
          userId,
        });
      },
    ),
  );

  fastify.post(
    "/runs/:id/enrichments",
    {
      config: { rateLimit: ENRICH_TIER },
      schema: {
        body: enrichmentBodySchema,
        description:
          "Enrich one person on this open run. Names, headline, location, timezone and photo are written only where the person has none. A run accepts 25 enrichments, failures included. A user accepts 70 in 24 hours. Sending the same handle again does not change the run.",
        params: runParamsSchema,
        response: {
          ...withOkResponse(enrichmentResponseSchema, "Run after the enrichment write"),
          ...conflictResponse,
          ...unprocessableResponse,
        },
        summary: "Enrich one Bridge profile",
      } satisfies FastifyZodOpenApiSchema,
    },
    withDomainRoute(
      { body: enrichmentBodySchema, params: runParamsSchema },
      async (ctx, { body, params, request }) => {
        const { userId } = requireBridgeSession(request);
        return ingestBridgeEnrichment({
          ctx,
          deviceId: requireBridgeDeviceId(request),
          enrichment: body.enrichment,
          handle: body.handle,
          runId: params.id,
          userId,
        });
      },
    ),
  );

  fastify.get(
    "/runs/:id/enrichment-candidates",
    {
      schema: {
        description:
          "List people to enrich on this open run although the run did not import them: people with a LinkedIn link and no LinkedIn data in Bondery. Newest connections come first. A person whose profile failed is left out for 30 days. The list is never longer than the enrichments this run may still write, and is empty when none are left.",
        params: runParamsSchema,
        response: {
          ...withOkResponse(candidatesResponseSchema, "LinkedIn handles to enrich"),
          ...conflictResponse,
        },
        summary: "List people to enrich",
      } satisfies FastifyZodOpenApiSchema,
    },
    withDomainRoute({ params: runParamsSchema }, async (_ctx, { params, request }) => {
      const { userId } = requireBridgeSession(request);
      return listBridgeEnrichmentCandidates({
        deviceId: requireBridgeDeviceId(request),
        runId: params.id,
        userId,
      });
    }),
  );

  fastify.post(
    "/runs/:id/enrichment-failures",
    {
      config: { rateLimit: ENRICH_TIER },
      schema: {
        body: enrichmentFailureBodySchema,
        description:
          "Record that the Bridge could not read one LinkedIn profile on this open run. It raises the failed count and uses one of the 25 enrichments of the run and one of the 70 in 24 hours. Sending the same handle again does not change the run.",
        params: runParamsSchema,
        response: {
          ...withOkResponse(enrichmentFailureResponseSchema, "Run after the failure write"),
          ...conflictResponse,
          ...unprocessableResponse,
        },
        summary: "Record a failed Bridge enrichment",
      } satisfies FastifyZodOpenApiSchema,
    },
    withDomainRoute(
      { body: enrichmentFailureBodySchema, params: runParamsSchema },
      async (_ctx, { body, params, request }) => {
        const { userId } = requireBridgeSession(request);
        return recordBridgeEnrichmentFailure({
          deviceId: requireBridgeDeviceId(request),
          handle: body.handle,
          runId: params.id,
          userId,
        });
      },
    ),
  );
};
