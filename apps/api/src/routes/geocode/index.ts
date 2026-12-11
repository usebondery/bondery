/**
 * Geocode proxy routes.
 * Proxies address suggestion lookups to Mapy.com so the private API key
 * never leaves the server.
 *
 * Both routes belong to the `maps` feature. A deployment without a Mapy.com key answers 404
 * `feature_unavailable` rather than an empty result: an address field that never suggests
 * anything, and a timezone that is always `null`, pretend the feature works. The client hides
 * the dropdown and keeps a plain text field instead (ADR 0038 section 9).
 */

import { mapSuggestionToContactAddress, parseMapSuggestions } from "@bondery/helpers/address";
import {
  geocodeSuggestQuerySchema,
  geocodeSuggestResponseWireSchema,
  geocodeTimezoneQuerySchema,
  geocodeTimezoneResponseWireSchema,
} from "@bondery/schemas/http";
import type { FastifyZodOpenApiSchema } from "fastify-zod-openapi";
import { getTimezoneForCoordinates } from "../../lib/integrations/mapy.js";
import { suggestPlaces } from "../../lib/integrations/mapy-suggest.js";
import type { AppRoutePlugin } from "../../lib/platform/fastify-types.js";
import { withOkResponse } from "../../lib/platform/openapi/responses.js";
import { GEOCODE_TIER } from "../../lib/platform/rate-limit.js";
import { registerFeatureGate } from "../../lib/platform/require-feature.js";

export const geocodeRoutes: AppRoutePlugin = async (fastify) => {
  fastify.addHook("onRoute", (routeOptions) => {
    if (routeOptions.schema) {
      routeOptions.schema.tags = ["Geocode"];
    }
  });

  registerFeatureGate(fastify, "address-lookup");

  fastify.get(
    "/suggest",
    {
      config: { rateLimit: GEOCODE_TIER },
      schema: {
        description: "Returns mapped address/place autocomplete entries from Mapy.com",
        querystring: geocodeSuggestQuerySchema,
        response: withOkResponse(geocodeSuggestResponseWireSchema, "Address suggestions"),
        summary: "Suggest addresses",
      } satisfies FastifyZodOpenApiSchema,
    },
    async (request, reply) => {
      const { search, mode = "address" } = request.query;

      const addresses = parseMapSuggestions(await suggestPlaces(search, mode)).map((item) =>
        mapSuggestionToContactAddress(item, { type: "home" }),
      );

      return reply.send({ addresses });
    },
  );

  fastify.get(
    "/timezone",
    {
      config: { rateLimit: GEOCODE_TIER },
      schema: {
        description: "Returns the IANA timezone for a latitude/longitude pair from Mapy.com",
        querystring: geocodeTimezoneQuerySchema,
        response: withOkResponse(geocodeTimezoneResponseWireSchema, "Timezone lookup result"),
        summary: "Resolve a timezone",
      } satisfies FastifyZodOpenApiSchema,
    },
    async (request, reply) => {
      const { lat, lon } = request.query;

      try {
        const timezone = await getTimezoneForCoordinates(lat, lon);
        return reply.send({ timezone });
      } catch (error) {
        request.log.error({ err: error, lat, lon }, "Geocode timezone handler error");
        return reply.send({ timezone: null });
      }
    },
  );
};
