/**
 * The conditional startup rule from ADR 0038 section 4, in both directions.
 *
 * Phase 0 set the Stripe keys to `requiredIn: []` so the shipped example file could ship them
 * blank. That removed the startup guard with them: a Bondery Cloud deploy that lost its Stripe
 * secret booted with only a log line. The registry brings the guard back without taking the
 * blank example away from a self-hoster.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assertNoEnvProblems, findEnvProblems } from "@bondery/helpers/env";
import {
  FEATURE_IDS,
  FEATURE_REGISTRY,
  getRequiredEnvKeysForEnabledFeatures,
} from "@bondery/helpers/features";
import { provisionWebappClient } from "../lib/bootstrap/provision-oauth-clients.js";
import {
  assertRequiredEnvAtStartup,
  assertSafeSecretsBeforeMigration,
  getApiStartupRequiredEnvVars,
} from "../lib/platform/required-env.js";

const BILLING_FLAG = "BONDERY_PUBLIC_BILLING_UPGRADES_ENABLED";

/** A directory with no env file, so the validator reads `process.env` alone. */
const NO_ENV_FILE_PATH = "/bondery-startup-required-env-test";

const STRIPE_KEYS = FEATURE_REGISTRY.billing.requires;

const OAUTH_SECRET = "BONDERY_PRIVATE_WEBAPP_OAUTH_CLIENT_SECRET";
const SHORT_OAUTH_SECRET_RE = /BONDERY_PRIVATE_WEBAPP_OAUTH_CLIENT_SECRET must have at least 32/u;

const MISSING_SECRET_KEY_RE = /BONDERY_PRIVATE_STRIPE_SECRET_KEY/u;

/** Keys of every feature that has no operator switch. */
function switchlessFeatureKeys(): readonly string[] {
  return FEATURE_IDS.filter((id) => !FEATURE_REGISTRY[id].enabledBy).flatMap(
    (id) => FEATURE_REGISTRY[id].requires,
  );
}

/**
 * Runs the real validator and keeps the problems of feature keys.
 *
 * The other required settings are absent here on purpose: this test is about the condition.
 */
function validate(env: Record<string, string>): void {
  const featureKeys = new Set([...STRIPE_KEYS, ...switchlessFeatureKeys()]);
  const problems = findEnvProblems({
    env,
    environment: "production",
    extraRequired: getRequiredEnvKeysForEnabledFeatures(env),
    target: "api",
  });
  assertNoEnvProblems(problems.filter((problem) => featureKeys.has(problem.name)));
}

describe("the startup required list", () => {
  it("requires every Stripe key once the operator switches upgrades on", () => {
    const required = getApiStartupRequiredEnvVars({ [BILLING_FLAG]: "true" }, "production");
    for (const key of STRIPE_KEYS) {
      assert.ok(required.includes(key), `${key} must be required when upgrades are on`);
    }
  });

  it("requires no Stripe key while the operator leaves upgrades off", () => {
    const required = getApiStartupRequiredEnvVars({ [BILLING_FLAG]: "false" }, "production");
    for (const key of STRIPE_KEYS) {
      assert.equal(required.includes(key), false, `${key} must not be required`);
    }
  });

  it("requires no Stripe key when the switch is absent, as on a bare self-host", () => {
    const required = getApiStartupRequiredEnvVars({}, "production");
    for (const key of STRIPE_KEYS) {
      assert.equal(required.includes(key), false, `${key} must not be required`);
    }
  });

  it("never requires a key of a feature that has no switch", () => {
    const required = getApiStartupRequiredEnvVars({ [BILLING_FLAG]: "true" }, "production");
    for (const key of switchlessFeatureKeys()) {
      assert.equal(required.includes(key), false, `${key} must never stop a boot`);
    }
  });

  it("lists each name once", () => {
    const required = getApiStartupRequiredEnvVars({ [BILLING_FLAG]: "true" }, "production");
    assert.equal(new Set(required).size, required.length);
  });
});

describe("the startup validator, against that list", () => {
  it("stops a boot that switched upgrades on and lost one Stripe key", () => {
    const env: Record<string, string> = { [BILLING_FLAG]: "true" };
    for (const key of STRIPE_KEYS) {
      env[key] = `${key.toLowerCase()}-real-value`;
    }
    env["BONDERY_PRIVATE_STRIPE_SECRET_KEY"] = "";

    assert.throws(
      () => validate(env),
      MISSING_SECRET_KEY_RE,
      "a missing Stripe key must stop the boot",
    );
  });

  it("boots when upgrades are on and every Stripe key holds a value", () => {
    const env: Record<string, string> = { [BILLING_FLAG]: "true" };
    for (const key of STRIPE_KEYS) {
      env[key] = `${key.toLowerCase()}-real-value`;
    }

    assert.doesNotThrow(() => validate(env));
  });

  it("boots with every Stripe key blank while upgrades are off", () => {
    const env: Record<string, string> = { [BILLING_FLAG]: "false" };
    for (const key of STRIPE_KEYS) {
      env[key] = "";
    }

    assert.doesNotThrow(() => validate(env));
  });

  it("boots on a bare self-host, with no feature key set at all", () => {
    const env: Record<string, string> = {};
    for (const key of [...STRIPE_KEYS, ...switchlessFeatureKeys()]) {
      env[key] = "";
    }

    assert.doesNotThrow(() => validate(env));
  });
});

describe("the length of the webapp OAuth client secret", () => {
  /** Runs the whole startup check with every required variable set and the given secret. */
  function boot(secret: string): void {
    const previous = process.env;
    const required = getApiStartupRequiredEnvVars({}, "production");
    process.env = {
      ...Object.fromEntries(required.map((key) => [key, "x".repeat(32)])),
      BONDERY_PUBLIC_API_URL: "https://api.acme.test",
      BONDERY_PUBLIC_STORAGE_URL: "https://storage.acme.test",
      BONDERY_PUBLIC_WEBAPP_URL: "https://app.acme.test",
      BONDERY_PUBLIC_WEBSITE_URL: "https://acme.test",
      NODE_ENV: "production",
      [OAUTH_SECRET]: secret,
    };
    try {
      assertRequiredEnvAtStartup(NO_ENV_FILE_PATH);
    } finally {
      process.env = previous;
    }
  }

  it("stops the boot when the secret is one character short", () => {
    assert.throws(() => boot("a".repeat(31)), SHORT_OAUTH_SECRET_RE);
  });

  it("stops provisioning before it stores the hash of a short secret", async () => {
    const previous = process.env;
    process.env = {
      ...previous,
      BONDERY_PUBLIC_WEBAPP_OAUTH_CLIENT_ID: "webapp-client",
      [OAUTH_SECRET]: "a".repeat(31),
    };
    try {
      await assert.rejects(provisionWebappClient("https://api.example.com"), SHORT_OAUTH_SECRET_RE);
    } finally {
      process.env = previous;
    }
  });

  it("boots when the secret has the minimum length", () => {
    assert.doesNotThrow(() => boot("a".repeat(32)));
  });
});

describe("the secret check before a migration", () => {
  function check(env: NodeJS.ProcessEnv): void {
    const previous = process.env;
    process.env = { NODE_ENV: "production", ...env };
    try {
      assertSafeSecretsBeforeMigration();
    } finally {
      process.env = previous;
    }
  }

  it("accepts missing settings, because an older compose file does not pass them all", () => {
    assert.doesNotThrow(() => check({}));
  });

  it("stops at a short secret", () => {
    assert.throws(() => check({ [OAUTH_SECRET]: "short" }), SHORT_OAUTH_SECRET_RE);
  });
});
