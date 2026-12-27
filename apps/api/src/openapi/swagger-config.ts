/** Static OpenAPI document metadata for @fastify/swagger. */

import { DEV_URLS, PROJECT_OPENAPI_LICENSE } from "@bondery/schemas/constants";

export const swaggerOpenApiConfig = {
  components: {
    securitySchemes: {
      apiKeyAuth: {
        bearerFormat: "API Key",
        description:
          "Long-lived API key created in Settings → API keys. " +
          "Format: `bondery_key_<keyId>_<secret>`. " +
          "Only works on integration routes (contacts, groups, tags, interactions, " +
          "imports, share, geocode). Supports `read` (GET/HEAD) or `full` access.",
        scheme: "bearer",
        type: "http",
      },
      bearerAuth: {
        bearerFormat: "JWT",
        description:
          "Better Auth session access token (OAuth 2.1) from the webapp or mobile app. " +
          "Send as `Authorization: Bearer <access_token>`.",
        scheme: "bearer",
        type: "http",
      },
    },
  },
  info: {
    contact: { name: "Bondery Support", url: "https://usebondery.com" },
    description:
      "REST API for the Bondery application — a contact and relationship management platform.\n\n" +
      "## Authentication\n\n" +
      "Most endpoints require authentication via a Better Auth session cookie or a " +
      "Bearer token (session JWT or long-lived API key).\n\n" +
      "**Session auth:** Sign in via the webapp or mobile app; send the OAuth access " +
      "token as `Authorization: Bearer …` or rely on the webapp session cookie.\n\n" +
      "**API keys:** Create keys in Settings → API keys. Send " +
      "`Authorization: Bearer bondery_key_…` on allowed integration routes " +
      "(contacts, groups, tags, interactions, imports, share, geocode). " +
      "Keys support `read` (GET/HEAD) or `full` access. See the authentication guide.\n\n" +
      "Endpoints under `/api/me/api-keys`, `/api/me/mcp-consents`, `/api/sync`, `/api/chat`, " +
      "`/api/subscriptions`, and `/api/extension` do not accept API keys. " +
      "AI assistants use `POST /mcp` with an MCP OAuth token, not this REST API.",
    license: PROJECT_OPENAPI_LICENSE,
    title: "Bondery API",
    version: "1.0.0",
  },
  openapi: "3.0.3",
  servers: [
    {
      description: "Local development server",
      url: DEV_URLS.api,
    },
    { description: "Production server", url: "https://api.usebondery.com" },
  ],
  tags: [
    {
      description:
        "Liveness and readiness probes. `GET /health/live` returns 200 when the process is running (no dependency checks). `GET /health/ready` probes Postgres, object storage, Redis, and integration config; cached for one minute, rate limited to five requests per minute per client; returns 503 when critical dependencies are unavailable.",
      name: "Health",
    },
    {
      description:
        "Which optional features this deployment can offer. `GET /features` returns one entry per feature (billing, maps, AI chat, analytics) with its state and a stable reason code — no env key names, no values, no operator detail. Resolved at API boot and unauthenticated, so a sign-in page can hide what does not work here. A route that belongs to an unavailable feature answers 404 `feature_unavailable`.",
      name: "Features",
    },
    {
      description:
        "Public authentication metadata. `GET /oauth-providers` reports which sign-in providers are configured on this API process (GitHub, LinkedIn, email/magic-link — booleans only). Social sign-in and account linking still go through Better Auth at `/auth/*`.",
      name: "Auth",
    },
    { description: "Contact management operations", name: "Contacts" },
    { description: "Group management operations", name: "Groups" },
    { description: "Tag management operations", name: "Tags" },
    { description: "Interaction timeline events", name: "Interactions" },
    { description: "Contact import from social platforms", name: "Import" },
    { description: "Share contacts via email", name: "Share" },
    { description: "Address autocomplete and geocoding proxy", name: "Geocode" },
    {
      description: "Authenticated user profile, settings, and feedback",
      name: "Me",
    },
    {
      description: "Mobile offline sync — bootstrap, pull, and push",
      name: "Sync",
    },
    {
      description: "Browser extension integration endpoints",
      name: "Extension",
    },
    {
      description:
        "Public mobile app configuration. `GET /mobile/manifest` advertises the current production CalVer for a non-blocking update check. Not a health probe — use `GET /health/live` for liveness.",
      name: "Mobile",
    },
    {
      description:
        "Bondery Bridge. `GET /bridge/manifest` is public and advertises the OAuth client, the minimum Bridge version, and installer URLs. Device routes require a Bridge access token and `X-Bondery-Bridge-Version`. Routes other than registration also require `X-Bondery-Bridge-Device`.",
      name: "Bridge",
    },
    { description: "AI chat assistant", name: "Chat" },
    {
      description: "Subscription and billing management",
      name: "Subscriptions",
    },
    {
      description: "Inbound webhooks from third-party services",
      name: "Webhooks",
    },
    {
      description: "Service-to-service endpoints (not user-facing)",
      name: "Internal",
    },
  ],
};
