/**
 * `GET /features` — the public feature snapshot.
 *
 * Unauthenticated on purpose: the login page has to know what this deployment offers before a
 * session exists, so it can hide a sign-in route that does not work here. Mobile and the
 * extension read the same list at start.
 *
 * The response is the public three fields per feature and nothing else. `toPublicFeatureList`
 * owns that mapping and explains why the internal `isConfigured` stays out of it.
 *
 * The route is registered on every deployment, like every other feature route, so the OpenAPI
 * document is identical everywhere and a scanner learns nothing from the route table. It is the
 * answer that varies, never the route.
 *
 * See `docs/adr/0038-feature-availability.mdx` section 6.
 */

import { API_ROUTES } from "@bondery/helpers/globals/paths";
import { featuresResponseSchema } from "@bondery/schemas/features";
import type { FastifyZodOpenApiSchema } from "fastify-zod-openapi";
import type { AppFastifyInstance } from "./fastify-types.js";
import { toPublicFeatureList } from "./features.js";
import { withOkResponse } from "./openapi/responses.js";

/** How long a client may reuse the answer. The snapshot is frozen until the API restarts. */
const CACHE_CONTROL = "public, max-age=60";

const DESCRIPTION =
  "Which optional features this deployment can offer: billing, address lookup, AI chat and analytics. " +
  "Each entry is an id, a state (available, disabled, unconfigured or unlicensed) and a stable " +
  "reason code. No env key names, no values, and no operator detail. " +
  "Resolved at API boot, so restart the API after changing the keys or the switch of a feature. " +
  "Unauthenticated, because a sign-in page needs the answer before a session exists. " +
  "Cached by clients for up to 60 seconds.";

export function registerFeaturesRoutes(fastify: AppFastifyInstance): void {
  fastify.get(
    API_ROUTES.FEATURES,
    {
      schema: {
        description: DESCRIPTION,
        response: withOkResponse(featuresResponseSchema, "Feature availability on this deployment"),
        summary: "List feature availability",
        tags: ["Features"],
      } satisfies FastifyZodOpenApiSchema,
    },
    async (request, reply) =>
      reply
        .header("Cache-Control", CACHE_CONTROL)
        .send({ features: toPublicFeatureList(request.server.features) }),
  );
}
