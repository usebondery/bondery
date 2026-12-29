import { prisma } from "@bondery/db";
import type { SyncPushResult } from "@bondery/schemas/sync";
import { syncPushRequestSchema, syncPushResponseSchema } from "@bondery/schemas/sync";
import type { FastifyZodOpenApiSchema } from "fastify-zod-openapi";
import { getAuth } from "../../lib/platform/auth/strategies.js";
import type { AppRoutePlugin } from "../../lib/platform/fastify-types.js";
import { withOkResponse } from "../../lib/platform/openapi/responses.js";
import { getLastServerSequence } from "../../lib/sync/idempotency.js";
import { validateSyncProtocolHeaders } from "../../lib/sync/protocol.js";
import { pushSyncMutation } from "../../lib/sync/push-mutation.js";

export const syncPushRoutes: AppRoutePlugin = async (fastify): Promise<void> => {
  fastify.addHook("onRoute", (routeOptions) => {
    if (routeOptions.schema) {
      routeOptions.schema.tags = ["Sync"];
    }
  });

  fastify.post(
    "/push",
    {
      schema: {
        body: syncPushRequestSchema,
        description: "Apply sync mutations from the client device.",
        response: withOkResponse(syncPushResponseSchema, "Sync push results"),
        summary: "Push sync mutations",
      } satisfies FastifyZodOpenApiSchema,
    },
    async (request, reply) => {
      if (!validateSyncProtocolHeaders(request, reply)) {
        return;
      }

      const { mutations, deviceId } = request.body;
      const { user } = getAuth(request);
      const ctx = {
        db: prisma,
        log: request.log,
        user,
        wakeMeta: { sourceDeviceId: deviceId },
      };

      const sortedMutations = [...mutations].sort((a, b) => a.clientSequence - b.clientSequence);

      const results: SyncPushResult[] = [];

      // One after another: a later change can depend on an earlier one.
      for (const mutation of sortedMutations) {
        results.push(await pushSyncMutation(ctx, mutation));
      }

      const nextServerSequence = await getLastServerSequence(prisma, user.id);

      return {
        nextServerSequence,
        results,
        serverTime: new Date().toISOString(),
      };
    },
  );
};
