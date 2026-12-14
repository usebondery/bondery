/**
 * Public Bridge discovery. Not a health probe.
 * `linkedinConnectionSync` is the operator stop switch. It stays false until
 * run ingestion exists. Device routes and the run lease do not flip it.
 */

import { MIN_BRIDGE_VERSION } from "@bondery/helpers";
import { BRIDGE_OAUTH_CLIENT_ID } from "@bondery/helpers/env/oauth-client-ids";
import { API_ROUTES } from "@bondery/helpers/globals/paths";
import { bridgeManifestSchema } from "@bondery/schemas/bridge";
import type { FastifyZodOpenApiSchema } from "fastify-zod-openapi";
import {
  OAUTH_PROVIDER_SCOPES,
  resolveApiResourceIdentifier,
  resolveOAuthIssuerIdentifier,
} from "../auth/auth-public.js";
import type { AppFastifyInstance } from "../platform/fastify-types.js";
import { withUnmeteredOkResponse } from "../platform/openapi/responses.js";

const LINKEDIN_CONNECTION_SYNC_ENABLED = false;

export function registerBridgeManifestRoute(fastify: AppFastifyInstance): void {
  fastify.get(
    `${API_ROUTES.BRIDGE}/manifest`,
    {
      config: { rateLimit: false },
      schema: {
        description:
          "Public Bondery Bridge configuration. `minBridgeVersion` is the HTTP 426 floor. " +
          "`downloads` is empty until a Bridge release is published. " +
          "Not a health probe — use `GET /health/live` for liveness.",
        response: withUnmeteredOkResponse(bridgeManifestSchema, "Bridge manifest"),
        summary: "Fetch the Bridge manifest",
        tags: ["Bridge"],
      } satisfies FastifyZodOpenApiSchema,
    },
    () => {
      const apiBaseUrl = resolveApiResourceIdentifier();
      const issuer = resolveOAuthIssuerIdentifier();
      return {
        apiBaseUrl,
        capabilities: { linkedinConnectionSync: LINKEDIN_CONNECTION_SYNC_ENABLED },
        downloads: [],
        minBridgeVersion: MIN_BRIDGE_VERSION,
        oauth: {
          authorizationEndpoint: `${issuer}/oauth2/authorize`,
          clientId: BRIDGE_OAUTH_CLIENT_ID,
          issuer,
          revocationEndpoint: `${issuer}/oauth2/revoke`,
          scopes: [...OAUTH_PROVIDER_SCOPES],
          tokenEndpoint: `${issuer}/oauth2/token`,
        },
      };
    },
  );
}
