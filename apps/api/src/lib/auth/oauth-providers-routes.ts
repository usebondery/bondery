import { API_ROUTES } from "@bondery/helpers/globals/paths";
import {
  type OAuthProvidersBitmap,
  oauthProvidersResponseSchema,
} from "@bondery/schemas/oauth-providers";
import type { FastifyZodOpenApiSchema } from "fastify-zod-openapi";
import type { AppFastifyInstance } from "../platform/fastify-types.js";
import { withOkResponse } from "../platform/openapi/responses.js";
import { isEmailConfigured } from "./oauth-provider-config.js";

const DESCRIPTION =
  "Public snapshot of which sign-in providers this API offers. " +
  "Booleans only. No client ids, secrets, SMTP credentials, or reasons. " +
  "GitHub and LinkedIn read the `auth-github` and `auth-linkedin` entries of `GET /features`, so the two cannot disagree. " +
  "Email reads the SMTP configuration. The snapshot is computed at API boot; restart the API after changing the credentials. " +
  "Unauthenticated. Cached by clients for up to 60 seconds.";

/**
 * The bitmap, built from the feature snapshot. It stays a separate endpoint because email has no
 * registry entry and because released mobile and extension builds read this shape.
 */
function buildBitmap(fastify: AppFastifyInstance): OAuthProvidersBitmap {
  return Object.freeze({
    email: isEmailConfigured,
    github: fastify.features["auth-github"].state === "available",
    linkedin: fastify.features["auth-linkedin"].state === "available",
  });
}

export function registerOAuthProvidersRoutes(fastify: AppFastifyInstance): void {
  const oauthProviders = buildBitmap(fastify);

  fastify.get(
    API_ROUTES.OAUTH_PROVIDERS,
    {
      schema: {
        description: DESCRIPTION,
        response: withOkResponse(oauthProvidersResponseSchema, "Configured social OAuth providers"),
        summary: "List sign-in providers",
        tags: ["Auth"],
      } satisfies FastifyZodOpenApiSchema,
    },
    async (_request, reply) =>
      reply.header("Cache-Control", "public, max-age=60").send({ oauthProviders }),
  );
}
