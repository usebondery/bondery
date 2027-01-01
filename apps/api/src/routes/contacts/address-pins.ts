/**
 * Contacts — Address Pin Routes
 * Progress of the map pin lookups, and the addresses that the map service does not know.
 */

import {
  addressesWithoutPinResponseSchema,
  addressPinProgressSchema,
  apiSuccessResponseSchema,
  setAddressPinRequestSchema,
} from "@bondery/schemas";
import { addressesWithoutPinQuerySchema, uuidParamSchema } from "@bondery/schemas/http";
import type { FastifyZodOpenApiSchema } from "fastify-zod-openapi";
import {
  listAddressesWithoutPin,
  setAddressKept,
  setAddressPin,
} from "../../domains/contacts/address-pins/missing-pins.js";
import { getAddressPinProgress } from "../../domains/contacts/address-pins/progress.js";
import type { AppFastifyInstance } from "../../lib/platform/fastify-types.js";
import { withOkResponse } from "../../lib/platform/openapi/responses.js";
import { withDomainRoute } from "../../lib/platform/with-domain-route.js";

export function registerAddressPinRoutes(fastify: AppFastifyInstance): void {
  fastify.get(
    "/address-pins/progress",
    {
      schema: {
        description: "Return the progress of the newest run of map pin lookups.",
        response: withOkResponse(addressPinProgressSchema, "Address pin progress"),
        summary: "Fetch address pin progress",
      } satisfies FastifyZodOpenApiSchema,
    },
    withDomainRoute(async (ctx) => getAddressPinProgress(ctx)),
  );

  fastify.get(
    "/address-pins/missing",
    {
      schema: {
        description: "List the saved addresses that the map service does not know.",
        querystring: addressesWithoutPinQuerySchema,
        response: withOkResponse(addressesWithoutPinResponseSchema, "Addresses without a pin"),
        summary: "List addresses without a pin",
      } satisfies FastifyZodOpenApiSchema,
    },
    withDomainRoute({ query: addressesWithoutPinQuerySchema }, async (ctx, { query }) =>
      listAddressesWithoutPin(ctx, { ...query, kept: query.kept === "true" }),
    ),
  );

  fastify.put(
    "/address-pins/:id",
    {
      schema: {
        body: setAddressPinRequestSchema,
        description:
          "Put a saved address at a chosen place on the map. The text of the address stays as it is.",
        params: uuidParamSchema,
        response: withOkResponse(apiSuccessResponseSchema, "Address pin saved"),
        summary: "Set the pin of an address",
      } satisfies FastifyZodOpenApiSchema,
    },
    withDomainRoute(
      { body: setAddressPinRequestSchema, params: uuidParamSchema },
      async (ctx, { body, params }) => setAddressPin(ctx, params.id, body),
    ),
  );

  fastify.patch(
    "/address-pins/:id/keep",
    {
      schema: {
        description: "Keep an address without a pin and hide it from the recommendations.",
        params: uuidParamSchema,
        response: withOkResponse(apiSuccessResponseSchema, "Address kept"),
        summary: "Keep an address without a pin",
      } satisfies FastifyZodOpenApiSchema,
    },
    withDomainRoute({ params: uuidParamSchema }, async (ctx, { params }) =>
      setAddressKept(ctx, params.id, true),
    ),
  );

  fastify.patch(
    "/address-pins/:id/restore",
    {
      schema: {
        description: "Show a kept address in the recommendations again.",
        params: uuidParamSchema,
        response: withOkResponse(apiSuccessResponseSchema, "Address restored"),
        summary: "Restore a kept address",
      } satisfies FastifyZodOpenApiSchema,
    },
    withDomainRoute({ params: uuidParamSchema }, async (ctx, { params }) =>
      setAddressKept(ctx, params.id, false),
    ),
  );
}
