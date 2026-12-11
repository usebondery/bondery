/**
 * `requireFeature`: the one gate every route of an optional feature passes through.
 *
 * The cases that matter are the two that answer 404 (`disabled` and `unconfigured`), the one
 * that lets the request through (`available`), and the 403 the paid-license seam will use.
 *
 * Routes are registered in every deployment, so these tests gate the same route object and
 * change only the snapshot, which is what a deployment changes.
 */

import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import type { FeatureId, FeatureSnapshot, FeatureStatus } from "@bondery/helpers/features";
import { API_ROUTES } from "@bondery/helpers/globals/paths";
import { getErrorDefinition } from "@bondery/schemas/errors";
import Fastify, { type FastifyInstance, type RouteOptions } from "fastify";
import {
  fastifyZodOpenApiPlugin,
  serializerCompiler,
  validatorCompiler,
} from "fastify-zod-openapi";
import { mapErrorToResponse } from "../lib/platform/errors/map-to-response.js";
import { registerFeatureGate } from "../lib/platform/require-feature.js";
import { configureBilling } from "../services/billing/stripe.js";
import { featureSnapshotFor, fullyConfiguredFeatureEnv } from "./feature-snapshot.js";
import { loadTestEnv } from "./load-test-env.js";

loadTestEnv();

const BILLING_FLAG = "BONDERY_PUBLIC_BILLING_UPGRADES_ENABLED";
const GATED_PATH = "/gated";

/** A snapshot with one feature forced into a state the registry cannot reach on its own. */
function snapshotWithState(id: FeatureId, state: FeatureStatus["state"]): FeatureSnapshot {
  const base = featureSnapshotFor(fullyConfiguredFeatureEnv());
  return Object.freeze({
    ...base,
    [id]: Object.freeze({ ...base[id], reason: "license_required", state }),
  }) as FeatureSnapshot;
}

/** One route behind one gate, plus the route table so a test can read the declaration. */
async function buildGatedApp(
  id: FeatureId,
  features: FeatureSnapshot,
): Promise<{ app: FastifyInstance; routes: RouteOptions[] }> {
  const app = Fastify({ logger: false });
  const routes: RouteOptions[] = [];

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  await app.register(fastifyZodOpenApiPlugin);

  app.decorate("features", features);
  app.setErrorHandler((error, request, reply) => {
    const { statusCode, body } = mapErrorToResponse(
      error as Parameters<typeof mapErrorToResponse>[0],
      request,
    );
    return reply.status(statusCode).send(body);
  });

  await app.register(async (instance) => {
    instance.addHook("onRoute", (routeOptions) => {
      routes.push(routeOptions);
    });
    registerFeatureGate(instance, id);
    instance.get(GATED_PATH, async () => ({ reached: true }));
  });

  await app.ready();
  return { app, routes };
}

/** A bare app carrying one real route plugin, with the snapshot a deployment would report. */
async function buildPluginApp(
  plugin: Parameters<FastifyInstance["register"]>[0],
  prefix: string,
  features: FeatureSnapshot,
): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  await app.register(fastifyZodOpenApiPlugin);

  app.decorate("features", features);
  app.setErrorHandler((error, request, reply) => {
    const { statusCode, body } = mapErrorToResponse(
      error as Parameters<typeof mapErrorToResponse>[0],
      request,
    );
    return reply.status(statusCode).send(body);
  });

  await app.register(plugin, { prefix });
  await app.ready();
  return app;
}

describe("a route behind requireFeature", () => {
  it("answers 404 feature_unavailable while the operator keeps the feature off", async () => {
    const { app } = await buildGatedApp(
      "billing",
      featureSnapshotFor({ ...fullyConfiguredFeatureEnv(), [BILLING_FLAG]: "false" }),
    );

    const response = await app.inject({ method: "GET", url: GATED_PATH });

    assert.equal(response.statusCode, 404);
    assert.equal(response.json().error.code, "feature_unavailable");
    assert.equal(response.json().error.type, "not_found_error");
  });

  it("answers 404 feature_unavailable while a required key is missing", async () => {
    const { app } = await buildGatedApp("address-lookup", featureSnapshotFor({}));

    const response = await app.inject({ method: "GET", url: GATED_PATH });

    assert.equal(response.statusCode, 404);
    assert.equal(response.json().error.code, "feature_unavailable");
  });

  it("reads a placeholder key as a missing one", async () => {
    const { app } = await buildGatedApp(
      "address-lookup",
      featureSnapshotFor({ BONDERY_PRIVATE_MAPS_KEY: "<your-maps-api-key>" }),
    );

    assert.equal((await app.inject({ method: "GET", url: GATED_PATH })).statusCode, 404);
  });

  it("lets the request through when the feature is available", async () => {
    const { app } = await buildGatedApp(
      "address-lookup",
      featureSnapshotFor(fullyConfiguredFeatureEnv()),
    );

    const response = await app.inject({ method: "GET", url: GATED_PATH });

    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json(), { reached: true });
  });

  it("answers 403 license_required for an unlicensed feature", async () => {
    // No registered feature declares an `entitlement`, so the registry cannot produce this
    // state yet. The gate is wired for it, so phase 5 adds a license source and not a branch.
    const { app } = await buildGatedApp("billing", snapshotWithState("billing", "unlicensed"));

    const response = await app.inject({ method: "GET", url: GATED_PATH });

    assert.equal(response.statusCode, 403);
    assert.equal(response.json().error.code, "license_required");
    assert.equal(response.json().error.type, "authorization_error");
  });

  it("leaks no feature name, reason or env key in the refusal", async () => {
    const { app } = await buildGatedApp("billing", featureSnapshotFor({ [BILLING_FLAG]: "false" }));

    const body = JSON.stringify((await app.inject({ method: "GET", url: GATED_PATH })).json());

    for (const leak of ["billing", "BONDERY_", "operator_disabled", "unconfigured"]) {
      assert.equal(body.includes(leak), false, leak);
    }
  });

  it("declares its feature on the route, where no OpenAPI document carries it", async () => {
    const { routes } = await buildGatedApp(
      "address-lookup",
      featureSnapshotFor(fullyConfiguredFeatureEnv()),
    );

    // Fastify adds a HEAD route beside the GET, so every entry carries the declaration.
    assert.ok(routes.length > 0);
    assert.deepEqual(
      [...new Set(routes.map((route) => route.config?.feature))],
      ["address-lookup"],
    );
  });
});

describe("the two new catalog codes", () => {
  it("maps feature_unavailable to 404 and license_required to 403", () => {
    assert.equal(getErrorDefinition("feature_unavailable").httpStatus, 404);
    assert.equal(getErrorDefinition("license_required").httpStatus, 403);
  });

  it("documents both codes at a stable doc_url", () => {
    assert.equal(
      getErrorDefinition("feature_unavailable").docPath,
      "/docs/api/errors/feature_unavailable",
    );
    assert.equal(
      getErrorDefinition("license_required").docPath,
      "/docs/api/errors/license_required",
    );
  });
});

describe("the geocode suggest route without a Mapy.com key", () => {
  it("answers 404 feature_unavailable instead of an empty address list", async () => {
    const { geocodeRoutes } = await import("../routes/geocode/index.js");
    const app = await buildPluginApp(geocodeRoutes, API_ROUTES.GEOCODE, featureSnapshotFor({}));

    const response = await app.inject({
      method: "GET",
      url: `${API_ROUTES.GEOCODE_SUGGEST}?search=Prague`,
    });

    assert.equal(response.statusCode, 404);
    assert.equal(response.json().error.code, "feature_unavailable");
    // An empty list would tell the client the feature works and found nothing.
    assert.equal(Object.hasOwn(response.json(), "addresses"), false);
  });
});

/**
 * The Stripe webhook route, which is gated on credentials and not on the operator switch.
 *
 * Both tests stop at the missing `stripe-signature` header, which the handler checks before any
 * database work, so neither one needs Postgres.
 */
describe("the Stripe webhook route", () => {
  const CREDENTIALS = {
    monthlyPriceId: "price_monthly_feature_gate_test",
    secretKey: "sk_test_feature_gate_test",
    webhookSecret: "whsec_feature_gate_test",
  };

  afterEach(() => {
    configureBilling(null);
  });

  it("still records events while the operator keeps the upgrade button hidden", async () => {
    // Real Stripe keys with upgrades switched off. These operators have live subscribers, so a
    // cancellation or a failed payment has to reach the mirror. A 404 here would leave them
    // premium forever.
    const features = featureSnapshotFor({
      ...fullyConfiguredFeatureEnv(),
      [BILLING_FLAG]: "false",
    });
    assert.equal(features.billing.state, "disabled");
    assert.equal(features.billing.isConfigured, true);

    configureBilling(CREDENTIALS);
    const { stripeWebhookRoutes } = await import("../routes/webhooks/stripe.js");
    const app = await buildPluginApp(stripeWebhookRoutes, API_ROUTES.WEBHOOKS_STRIPE, features);

    const response = await app.inject({ method: "POST", url: API_ROUTES.WEBHOOKS_STRIPE });

    assert.notEqual(response.statusCode, 404);
    assert.equal(response.json().error.code, "bad_request");
  });

  it("answers 404 when the deployment holds no real Stripe keys", async () => {
    const { stripeWebhookRoutes } = await import("../routes/webhooks/stripe.js");
    const app = await buildPluginApp(
      stripeWebhookRoutes,
      API_ROUTES.WEBHOOKS_STRIPE,
      featureSnapshotFor({ BONDERY_PRIVATE_STRIPE_SECRET_KEY: "sk_live_<your-stripe-secret-key>" }),
    );

    const response = await app.inject({ method: "POST", url: API_ROUTES.WEBHOOKS_STRIPE });

    assert.equal(response.statusCode, 404);
    assert.equal(response.json().error.code, "feature_unavailable");
  });
});
