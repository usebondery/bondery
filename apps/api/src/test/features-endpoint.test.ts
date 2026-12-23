/**
 * `GET /features`: the public feature snapshot.
 *
 * Two things matter here, and the second is the security constraint of ADR 0038 phase 3.
 *
 * 1. The answer reflects the deployment: a feature the operator switched off reads `disabled`,
 *    a feature with a missing key reads `unconfigured`.
 * 2. The answer carries the three public fields and nothing else. `isConfigured` tells an
 *    anonymous caller whether the operator holds real credentials, and no env key name or env
 *    value may appear anywhere in the body.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { FEATURE_IDS, FEATURE_REGISTRY } from "@bondery/helpers/features";
import { API_ROUTES } from "@bondery/helpers/globals/paths";
import type { FeaturesResponse } from "@bondery/schemas/features";
import Fastify from "fastify";
import {
  type FastifyZodOpenApiTypeProvider,
  serializerCompiler,
  validatorCompiler,
} from "fastify-zod-openapi";
import type { AppFastifyInstance } from "../lib/platform/fastify-types.js";
import { registerFeaturesRoutes } from "../lib/platform/features-routes.js";
import { featureSnapshotFor, fullyConfiguredFeatureEnv } from "./feature-snapshot.js";
import { loadTestEnv } from "./load-test-env.js";

const PUBLIC_FIELDS = ["id", "reason", "state"];

/** Sorted so the assertion does not depend on key insertion order. */
function sortedKeys(value: object): string[] {
  return Object.keys(value).sort((left, right) => left.localeCompare(right));
}

/**
 * A bare Fastify instance with the route and one snapshot. `buildApp` would resolve the snapshot
 * from the process env, and these tests need to choose it.
 */
async function buildFeaturesApp(env: Record<string, string>) {
  const app = Fastify({ logger: false })
    .withTypeProvider<FastifyZodOpenApiTypeProvider>()
    .setValidatorCompiler(validatorCompiler)
    .setSerializerCompiler(serializerCompiler);

  app.decorate("features", featureSnapshotFor(env));
  registerFeaturesRoutes(app as unknown as AppFastifyInstance);
  await app.ready();
  return app;
}

async function readFeatures(env: Record<string, string>) {
  const app = await buildFeaturesApp(env);
  const response = await app.inject({ method: "GET", url: API_ROUTES.FEATURES });
  await app.close();
  return response;
}

describe("gET /features", () => {
  it("answers unauthenticated with every feature and the public fields only", async () => {
    loadTestEnv();
    const response = await readFeatures(fullyConfiguredFeatureEnv());

    assert.equal(response.statusCode, 200);
    assert.equal(response.headers["cache-control"], "public, max-age=60");

    const body = response.json() as FeaturesResponse;
    assert.deepEqual(
      body.features.map((feature) => feature.id),
      [...FEATURE_IDS],
    );

    for (const feature of body.features) {
      assert.deepEqual(sortedKeys(feature), PUBLIC_FIELDS);
      assert.equal(feature.state, "available");
      assert.equal(feature.reason, "available");
    }
  });

  it("never serializes isConfigured, which separates a switched-off feature from an unset one", async () => {
    loadTestEnv();
    // Real Stripe keys with the upgrade switch off: the one case where `isConfigured` and
    // `state` disagree, so it is the one case that could leak.
    const env = { ...fullyConfiguredFeatureEnv() };
    const switchKey = FEATURE_REGISTRY.billing.enabledBy;
    assert.ok(switchKey, "billing is expected to have an operator switch");
    env[switchKey] = "false";

    const response = await readFeatures(env);
    const body = response.json() as FeaturesResponse;
    const billing = body.features.find((feature) => feature.id === "billing");

    assert.ok(billing, "billing is expected in the response");
    assert.equal(billing.state, "disabled");
    assert.equal(billing.reason, "operator_disabled");
    assert.deepEqual(sortedKeys(billing), PUBLIC_FIELDS);
    assert.equal(response.body.includes("isConfigured"), false);
    assert.equal(response.body.includes("whenOff"), false);
  });

  it("names no env key and repeats no env value", async () => {
    loadTestEnv();
    const env = fullyConfiguredFeatureEnv();
    const response = await readFeatures(env);

    for (const [key, value] of Object.entries(env)) {
      assert.equal(response.body.includes(key), false, `response names the env key ${key}`);
      assert.equal(response.body.includes(value), false, `response repeats the value of ${key}`);
    }

    for (const id of FEATURE_IDS) {
      for (const key of FEATURE_REGISTRY[id].requires) {
        assert.equal(response.body.includes(key), false, `response names the env key ${key}`);
      }
    }
  });

  it("reports a feature with no key as unconfigured", async () => {
    loadTestEnv();
    const response = await readFeatures({});
    const body = response.json() as FeaturesResponse;

    const lookup = body.features.find((feature) => feature.id === "address-lookup");
    assert.ok(lookup);
    assert.equal(lookup.state, "unconfigured");
    assert.equal(lookup.reason, "configuration_missing");
  });
});
