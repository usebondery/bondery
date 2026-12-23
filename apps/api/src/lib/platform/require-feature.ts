/**
 * The one gate every route of an optional feature passes through.
 *
 * A route is registered in every deployment. Whether it answers is decided per request, from
 * the frozen `fastify.features` snapshot, so the OpenAPI document stays identical everywhere
 * and a scanner learns nothing from the route table.
 *
 * Two answers, and the status codes matter:
 *
 * - `disabled` and `unconfigured` answer 404 `feature_unavailable`. A 403 would tell an
 *   unauthenticated caller that the endpoint exists and an operator switched it off. A 404
 *   reads the same as "this never existed".
 * - `unlicensed` answers 403 `license_required`. The feature exists and the deployment may buy
 *   it. No registered feature declares an `entitlement` yet, so this answer is unreachable
 *   until phase 5 adds one (ADR 0038 section 10).
 *
 * Two gates, because an operator switch and a missing key are not the same refusal:
 *
 * - `registerFeatureGate` reads the state, which includes the operator switch. Every route a
 *   user drives belongs here.
 * - `registerConfiguredFeatureGate` reads only whether the deployment holds real credentials.
 *   It exists for an inbound callback from the provider, which reports what a user already
 *   bought. An operator switch governs whether somebody may buy, never whether we record what
 *   the provider tells us about an existing purchase.
 *
 * See `docs/adr/0038-feature-availability.mdx` section 5.
 */

import type { FeatureId, FeatureStatus } from "@bondery/helpers/features";
import type {
  FastifyContextConfig,
  FastifyInstance,
  FastifyRequest,
  preHandlerAsyncHookHandler,
} from "fastify";
import { FEATURE_UNAVAILABLE_MESSAGE, LICENSE_REQUIRED_MESSAGE } from "./errors/codes.js";
import { forbidden, notFound } from "./errors/http-errors.js";

/**
 * Which of the two gates a route sits behind. `state` is `requireFeature`: the feature must be
 * available. `configured` is `requireConfiguredFeature`: the deployment must hold the keys.
 */
type FeatureGateKind = "configured" | "state";

declare module "fastify" {
  interface FastifyContextConfig {
    /**
     * The optional feature this route belongs to. `registerFeatureGate` sets it, so the route
     * table says which feature gates a route without the OpenAPI document carrying it.
     */
    feature?: FeatureId;
    /**
     * Which gate the route uses. Set beside `feature`, so the route test can tell a user-driven
     * route (`state`) from a provider callback (`configured`) without reading the hooks.
     */
    featureGate?: FeatureGateKind;
  }
}

/** Records the feature and its gate on every route of this plugin, for the route table. */
function declareFeature(fastify: FastifyInstance, id: FeatureId, gate: FeatureGateKind): void {
  fastify.addHook("onRoute", (routeOptions) => {
    routeOptions.config = { ...routeOptions.config, feature: id, featureGate: gate };
  });
}

/** Logs the refusal and throws the 404. The reason never reaches the response. */
function refuseAsAbsent(request: FastifyRequest, id: FeatureId, status: FeatureStatus): never {
  // Debug, not warn: on a deployment that does not run this feature every call lands here,
  // and the boot log already names the feature once.
  request.log.debug(
    { feature: id, reason: status.reason, state: status.state },
    "Refused a request for a feature this deployment does not offer",
  );
  throw notFound(FEATURE_UNAVAILABLE_MESSAGE, "feature_unavailable");
}

/**
 * A pre-handler that refuses the request unless the feature is available on this deployment.
 *
 * Auth runs in `onRequest`, one phase earlier, so a caller with no session still reads 401 and
 * never learns which features this deployment offers.
 */
export function requireFeature(id: FeatureId): preHandlerAsyncHookHandler {
  return async (request: FastifyRequest): Promise<void> => {
    assertFeatureAvailable(request, id);
  };
}

/**
 * Throws the refusal for a feature that is not available, and returns when it is.
 *
 * `requireFeature` is this check as a hook. Call it directly where the feature is known only
 * from the request body, such as the Better Auth proxy, which serves every provider from one
 * wildcard route and learns which one a request names by reading the body.
 */
export function assertFeatureAvailable(request: FastifyRequest, id: FeatureId): void {
  const status = request.server.features[id];

  if (status.state === "available") {
    return;
  }

  if (status.state === "unlicensed") {
    throw forbidden(LICENSE_REQUIRED_MESSAGE, "license_required");
  }

  refuseAsAbsent(request, id, status);
}

/**
 * A pre-handler that refuses the request unless the deployment holds the feature's credentials.
 *
 * It reads `isConfigured` and nothing else, so an operator switch does not close the route. Use
 * it only for an inbound callback from the provider itself, where the request reports what a
 * user already has rather than asking to buy something. The placeholder rule still applies, so
 * a deployment running the shipped example keys answers 404 here as well.
 */
export function requireConfiguredFeature(id: FeatureId): preHandlerAsyncHookHandler {
  return async (request: FastifyRequest): Promise<void> => {
    const status = request.server.features[id];

    if (status.isConfigured) {
      return;
    }

    refuseAsAbsent(request, id, status);
  };
}

/**
 * Declares that every route in this plugin belongs to one feature, and gates them all on it.
 *
 * Call it beside the plugin's `onRoute` tag hook, before the routes. A route added to the
 * plugin later is gated with no further work, which is the point: a feature's routes cannot
 * drift apart from the feature.
 */
export function registerFeatureGate(fastify: FastifyInstance, id: FeatureId): void {
  declareFeature(fastify, id, "state");
  fastify.addHook("preHandler", requireFeature(id));
}

/**
 * The options that gate one route on a feature, for a plugin that has an ungated route beside it.
 *
 * `registerFeatureGate` covers every route of a plugin. A plugin such as `/me/carddav` keeps one
 * route open (`GET` reports `enabled: false` so a client can hide the feature) and gates the
 * rest, so it spreads this into each gated route. The `preHandler` and the `config` tag come
 * together, so a route cannot name a feature without enforcing it.
 *
 * @param config - Other route config to keep, such as `idempotency: false`.
 */
export function gatedRouteOptions(
  id: FeatureId,
  config: FastifyContextConfig = {},
): { config: FastifyContextConfig; preHandler: preHandlerAsyncHookHandler } {
  return {
    config: { ...config, feature: id, featureGate: "state" },
    preHandler: requireFeature(id),
  };
}

/**
 * The same declaration, gated on the deployment holding credentials instead of on the state.
 *
 * Reserved for a provider callback. See the note on `requireConfiguredFeature`.
 */
export function registerConfiguredFeatureGate(fastify: FastifyInstance, id: FeatureId): void {
  declareFeature(fastify, id, "configured");
  fastify.addHook("preHandler", requireConfiguredFeature(id));
}

export type { FeatureGateKind };
