/**
 * Bridge management for the signed-in user. Session area, not the Bridge client shell.
 */

import {
  bridgeDeviceListResponseSchema,
  bridgeDeviceResponseSchema,
  bridgeRenameDeviceRequestSchema,
  bridgeRunListQuerySchema,
  bridgeRunListResponseSchema,
} from "@bondery/schemas/bridge";
import type { FastifyZodOpenApiSchema } from "fastify-zod-openapi";
import { z } from "zod";
import {
  listBridgeDevices,
  listBridgeRuns,
  renameBridgeDevice,
  signOutBridgeDevice,
} from "../../../lib/bridge/manage.js";
import { parsePagination } from "../../../lib/data/pagination.js";
import type { AppRoutePlugin } from "../../../lib/platform/fastify-types.js";
import { withOkResponse } from "../../../lib/platform/openapi/responses.js";
import { withDomainRoute } from "../../../lib/platform/with-domain-route.js";

const AT = "2026-12-14T08:00:00.000Z";
const DEVICE_ID = "11111111-1111-4111-8111-111111111111";
const INSTALL_ID = "22222222-2222-4222-8222-222222222222";
const RUN_ID = "33333333-3333-4333-8333-333333333333";

const deviceParamsSchema = z.object({
  id: z.uuid().describe("Computer identifier"),
});

const renameBodySchema = bridgeRenameDeviceRequestSchema.meta({
  example: { name: "Studio Mac" },
});

const deviceResponseSchema = bridgeDeviceResponseSchema.meta({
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

const runListResponseSchema = bridgeRunListResponseSchema.meta({
  example: {
    pagination: {
      hasMore: false,
      limit: 20,
      offset: 0,
      search: null,
      sort: "startedAtDesc",
      totalCount: 1,
    },
    runs: [
      {
        connector: "linkedin",
        deviceId: DEVICE_ID,
        discovered: 3,
        enriched: 2,
        errorCode: null,
        failed: 0,
        finishedAt: AT,
        id: RUN_ID,
        imported: 3,
        startedAt: AT,
        status: "ok",
        trigger: "schedule",
      },
    ],
  },
});

const deviceListResponseSchema = bridgeDeviceListResponseSchema.meta({
  example: {
    devices: [
      {
        appVersion: "0.1.0",
        connectors: [
          {
            accountLabel: "Casey Quinn",
            connector: "linkedin",
            nextRunAt: AT,
            status: "watching",
          },
        ],
        id: DEVICE_ID,
        installId: INSTALL_ID,
        lastRun: {
          errorCode: null,
          finishedAt: AT,
          id: RUN_ID,
          startedAt: AT,
          status: "ok",
          trigger: "schedule",
        },
        lastSeenAt: AT,
        name: "Studio Mac",
        platform: "macos",
        signedOutAt: null,
      },
    ],
  },
});

/** List routes. Register these before any Me route whose path contains an id. */
export const meBridgeListRoutes: AppRoutePlugin = async (fastify) => {
  fastify.addHook("onRoute", (routeOptions) => {
    if (routeOptions.schema) {
      routeOptions.schema.tags = ["Me"];
    }
  });

  fastify.get(
    "/bridge/devices",
    {
      schema: {
        description:
          "List computers that sync for the signed-in user, with connector state and the newest run. The provider account id is omitted.",
        response: withOkResponse(deviceListResponseSchema, "Bridge computers"),
        summary: "List Bridge computers",
      } satisfies FastifyZodOpenApiSchema,
    },
    withDomainRoute(async (ctx) => listBridgeDevices(ctx.user.id)),
  );

  fastify.get(
    "/bridge/runs",
    {
      schema: {
        description:
          "List Bridge runs for the signed-in user, newest start time first. `device_id` and `connector` are optional filters.",
        querystring: bridgeRunListQuerySchema,
        response: withOkResponse(runListResponseSchema, "Bridge runs"),
        summary: "List Bridge runs",
      } satisfies FastifyZodOpenApiSchema,
    },
    withDomainRoute({ query: bridgeRunListQuerySchema }, async (ctx, { query }) => {
      const { limit, offset } = parsePagination(query);
      return listBridgeRuns({
        connector: query.connector,
        deviceId: query.device_id,
        limit,
        offset,
        userId: ctx.user.id,
      });
    }),
  );
};

/** Rename and sign-out. Register these after other Me routes that use a path id. */
export const meBridgeDeviceRoutes: AppRoutePlugin = async (fastify) => {
  fastify.addHook("onRoute", (routeOptions) => {
    if (routeOptions.schema) {
      routeOptions.schema.tags = ["Me"];
    }
  });

  fastify.patch(
    "/bridge/devices/:id",
    {
      schema: {
        body: renameBodySchema,
        description: "Rename one computer owned by the signed-in user.",
        params: deviceParamsSchema,
        response: withOkResponse(deviceResponseSchema, "Renamed computer"),
        summary: "Rename a Bridge computer",
      } satisfies FastifyZodOpenApiSchema,
    },
    withDomainRoute(
      { body: renameBodySchema, params: deviceParamsSchema },
      async (ctx, { body, params }) =>
        renameBridgeDevice({ deviceId: params.id, name: body.name, userId: ctx.user.id }),
    ),
  );

  fastify.post(
    "/bridge/devices/:id/sign-out",
    {
      schema: {
        description:
          "Revoke the token family for one computer and mark it signed out. The computer row stays.",
        params: deviceParamsSchema,
        response: withOkResponse(deviceResponseSchema, "Signed-out computer"),
        summary: "Sign out a Bridge computer",
      } satisfies FastifyZodOpenApiSchema,
    },
    withDomainRoute({ params: deviceParamsSchema }, async (ctx, { params }) =>
      signOutBridgeDevice({ deviceId: params.id, userId: ctx.user.id }),
    ),
  );
};
