/**
 * Regression test for GitHub issue #182.
 *
 * A self-hoster deploys with billing upgrades off and the placeholder secret key from the
 * shipped example env. Opening Settings called the subscription sync route. That route used to
 * call Stripe with the placeholder, Stripe answered 401, and the webapp read the 401 as an
 * expired session and sent the user to the login page.
 *
 * Phase 0 stopped the route reaching Stripe. Phase 2 goes further: the route belongs to the
 * `billing` feature, so a deployment that does not do billing answers 404 `feature_unavailable`
 * and the client hides billing instead of calling it. The sync service keeps its own early exit
 * for the paths that reach it without a route.
 *
 * The test runs with no Postgres and no network stub: a call to either one would fail the test
 * rather than pass it.
 */

import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import {
  ALLOW_ALL_ENTITLEMENTS,
  isFeatureConfigured,
  resolveFeatures,
} from "@bondery/helpers/features";
import { API_ROUTES } from "@bondery/helpers/globals/paths";
import Fastify, { type FastifyInstance } from "fastify";
import {
  fastifyZodOpenApiPlugin,
  serializerCompiler,
  validatorCompiler,
} from "fastify-zod-openapi";
import { loadTestEnv } from "./load-test-env.js";

/** The value `deploy/bondery/.env.example` shipped when #182 was reported. */
const SHIPPED_PLACEHOLDER = "sk_live_<your-stripe-secret-key>";

loadTestEnv();
process.env["BONDERY_PUBLIC_BILLING_UPGRADES_ENABLED"] = "false";
process.env["BONDERY_PRIVATE_STRIPE_SECRET_KEY"] = SHIPPED_PLACEHOLDER;
process.env["BONDERY_PRIVATE_STRIPE_WEBHOOK_SECRET"] = "";
process.env["BONDERY_PUBLIC_STRIPE_PRICE_ID_MONTHLY"] = "";
process.env["BONDERY_PUBLIC_STRIPE_PRICE_ID_ANNUAL"] = "";
process.env["BONDERY_PUBLIC_STRIPE_PUBLISHABLE_KEY"] = "";

const { subscriptionSyncRoutes } = await import("../routes/subscriptions/sync.js");
const { mapErrorToResponse } = await import("../lib/platform/errors/map-to-response.js");
const { getBilling, getStripeClient } = await import("../services/billing/stripe.js");
const { syncSubscriptionFromStripe } = await import("../services/billing/sync.js");

/**
 * The sync route on a bare Fastify instance with a stubbed session. `buildApp()` needs Postgres,
 * and this repro must prove the route answers without one.
 *
 * The feature snapshot is resolved from the same env the running API would read, so the route
 * is gated on exactly what a self-hoster's deployment reports.
 */
async function buildSyncRouteApp(): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  await app.register(fastifyZodOpenApiPlugin);

  app.decorate(
    "features",
    resolveFeatures({ entitlements: ALLOW_ALL_ENTITLEMENTS, env: process.env }),
  );
  app.setErrorHandler((error, request, reply) => {
    const { statusCode, body } = mapErrorToResponse(
      error as Parameters<typeof mapErrorToResponse>[0],
      request,
    );
    return reply.status(statusCode).send(body);
  });

  app.decorateRequest("authUser", null);
  app.addHook("onRequest", async (request) => {
    request.authUser = { email: "self-hoster@example.com", id: "user-182" };
  });

  await app.register(subscriptionSyncRoutes, { prefix: API_ROUTES.SUBSCRIPTIONS_SYNC });
  await app.ready();
  return app;
}

describe("billing with a placeholder Stripe key (issue #182)", () => {
  let app: FastifyInstance;

  before(async () => {
    app = await buildSyncRouteApp();
  });

  it("reads the shipped placeholder as unconfigured", () => {
    assert.equal(
      isFeatureConfigured("billing", {
        BONDERY_PRIVATE_STRIPE_SECRET_KEY: SHIPPED_PLACEHOLDER,
        BONDERY_PRIVATE_STRIPE_WEBHOOK_SECRET: "whsec_<your-stripe-webhook-secret>",
        BONDERY_PUBLIC_STRIPE_PRICE_ID_ANNUAL: "price_<annual>",
        BONDERY_PUBLIC_STRIPE_PRICE_ID_MONTHLY: "price_<monthly>",
        BONDERY_PUBLIC_STRIPE_PUBLISHABLE_KEY: "pk_live_<your-stripe-publishable-key>",
      }),
      false,
    );
    assert.equal(isFeatureConfigured("billing", process.env), false);
  });

  it("builds no Stripe client from a placeholder key", () => {
    // Nothing configured billing, because the snapshot reports it unconfigured. An accessor
    // that returned a client here would call Stripe with the shipped example value.
    assert.equal(getStripeClient(), null);
    assert.equal(getBilling(), null);
  });

  it("answers the sync route with 404 feature_unavailable", async () => {
    const response = await app.inject({
      method: "POST",
      url: API_ROUTES.SUBSCRIPTIONS_SYNC,
    });

    assert.equal(response.statusCode, 404);
    assert.equal(response.json().error.code, "feature_unavailable");
  });

  it("names no feature, reason or env key in the response", async () => {
    const response = await app.inject({
      method: "POST",
      url: API_ROUTES.SUBSCRIPTIONS_SYNC,
    });

    const body = JSON.stringify(response.json());
    for (const secret of ["billing", "stripe", "STRIPE", "operator_disabled", "disabled"]) {
      assert.equal(body.includes(secret), false, secret);
    }
  });

  it("exits the sync service early, before any database or Stripe work", async () => {
    const result = await syncSubscriptionFromStripe({
      user: { email: "self-hoster@example.com", id: "user-182" },
    });

    assert.deepEqual(result, { reason: "stripe_not_configured", synced: false });
  });
});
