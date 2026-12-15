import type { FastifySchema, RouteOptions } from "fastify";

type OpenApiRouteArea = "integration" | "session" | "internal" | "bridge";

declare module "fastify" {
  interface FastifyContextConfig {
    /**
     * When false, a present Idempotency-Key is rejected.
     * SSE routes cannot store a body to replay.
     */
    idempotency?: boolean;
    /** Drives OpenAPI security and API key route policy. */
    openApiArea?: OpenApiRouteArea;
  }
}

const INTEGRATION_SECURITY: NonNullable<FastifySchema["security"]> = [
  { bearerAuth: [] },
  { apiKeyAuth: [] },
];
const SESSION_SECURITY: NonNullable<FastifySchema["security"]> = [{ bearerAuth: [] }];

export type { OpenApiRouteArea };

/**
 * Applies OpenAPI security, visibility metadata, and route config for API key policy.
 */
export function applyOpenApiRouteMeta(
  routeOptions: RouteOptions,
  options: { area: OpenApiRouteArea },
): void {
  routeOptions.config = {
    ...routeOptions.config,
    openApiArea: options.area,
  };

  if (!routeOptions.schema) {
    return;
  }

  if (options.area === "internal") {
    const tags = routeOptions.schema.tags ?? [];
    if (!tags.includes("Internal")) {
      routeOptions.schema.tags = [...tags, "Internal"];
    }
    return;
  }

  (routeOptions.schema as FastifySchema).security =
    options.area === "integration" ? INTEGRATION_SECURITY : SESSION_SECURITY;
}
