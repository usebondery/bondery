/**
 * Area-based route shells — attach openApiArea metadata and auth hooks at mount time.
 * Only this module (via register-all.ts) should wire auth for route trees.
 */

import type { RouteOptions } from "fastify";
import { enforceBridgeRequest } from "../bridge/guard.js";
import {
  registerApiKeyProtectedHooks,
  registerInternalAuthHooks,
  registerSessionAuthHooks,
} from "./auth/api-key-access.js";
import { registerNativeSessionAuthHooks } from "./auth/native-session.js";
import type { AppRoutePlugin } from "./fastify-types.js";
import { applyOpenApiRouteMeta, type OpenApiRouteArea } from "./openapi/meta.js";

function stampOpenApiArea(area: OpenApiRouteArea) {
  return (routeOptions: RouteOptions) => {
    applyOpenApiRouteMeta(routeOptions, { area });
    recordAuditedRoute(routeOptions, area);
  };
}

type AuditedRoute = {
  method: string;
  url: string;
  openApiArea: OpenApiRouteArea;
};

let routeSecurityAudit: AuditedRoute[] | null = null;

function recordAuditedRoute(routeOptions: RouteOptions, area: OpenApiRouteArea): void {
  if (!routeSecurityAudit) {
    return;
  }

  const methods = Array.isArray(routeOptions.method) ? routeOptions.method : [routeOptions.method];
  const url = routeOptions.url ?? "";

  for (const method of methods) {
    routeSecurityAudit.push({
      method: String(method).toUpperCase(),
      openApiArea: area,
      url,
    });
  }
}

/** Enable route metadata collection (used by route-security-audit.test.ts). */
export function enableRouteSecurityAudit(): void {
  routeSecurityAudit = [];
}

export function getRouteSecurityAudit(): AuditedRoute[] {
  return routeSecurityAudit ?? [];
}

export function disableRouteSecurityAudit(): void {
  routeSecurityAudit = null;
}

/** Integration routes: session or API key auth with route/method policy. */
export function integrationRoutes(plugin: AppRoutePlugin): AppRoutePlugin {
  return async (fastify) => {
    fastify.addHook("onRoute", stampOpenApiArea("integration"));
    registerApiKeyProtectedHooks(fastify);
    await fastify.register(plugin);
  };
}

/** Session routes: OAuth session only (no API keys). */
export function sessionRoutes(plugin: AppRoutePlugin): AppRoutePlugin {
  return async (fastify) => {
    fastify.addHook("onRoute", stampOpenApiArea("session"));
    registerSessionAuthHooks(fastify);
    await fastify.register(plugin);
  };
}

/**
 * Native Better Auth cookie session that must be fresh (no JWT-only, no API keys).
 * OpenAPI area stays `session` so API keys remain denied.
 */
export function nativeSessionRoutes(plugin: AppRoutePlugin): AppRoutePlugin {
  return async (fastify) => {
    fastify.addHook("onRoute", stampOpenApiArea("session"));
    registerNativeSessionAuthHooks(fastify);
    await fastify.register(plugin);
  };
}

/**
 * Bridge device routes: OAuth JWT for `bondery-bridge`, version floor, device header.
 * Management routes stay on the session shell.
 */
export function bridgeRoutes(plugin: AppRoutePlugin): AppRoutePlugin {
  return async (fastify) => {
    fastify.addHook("onRoute", stampOpenApiArea("bridge"));
    fastify.addHook("onRequest", async (request, reply) => enforceBridgeRequest(request, reply));
    await fastify.register(plugin);
  };
}

/** Internal routes: service-role bearer auth. */
export function internalRoutes(plugin: AppRoutePlugin): AppRoutePlugin {
  return async (fastify) => {
    fastify.addHook("onRoute", stampOpenApiArea("internal"));
    registerInternalAuthHooks(fastify);
    await fastify.register(plugin);
  };
}

/** OpenAPI metadata only — for routes with custom auth (WS ticket, webhook HMAC). */
export function openApiAreaRoutes(area: OpenApiRouteArea, plugin: AppRoutePlugin): AppRoutePlugin {
  return async (fastify) => {
    fastify.addHook("onRoute", stampOpenApiArea(area));
    await fastify.register(plugin);
  };
}
