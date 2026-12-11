/**
 * Every state, for every registered feature, including the three placeholder shapes: blank, an
 * angle-bracket template, and the shipped `exampleValue` itself.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ENV_MANIFEST } from "#env/manifest.js";
import { ALLOW_ALL_ENTITLEMENTS, type FeatureEntitlementSource } from "#features/entitlements.js";
import { FEATURE_IDS, FEATURE_REGISTRY, isAnthropicApiKeyUsable } from "#features/registry.js";
import {
  getRequiredEnvKeysForEnabledFeatures,
  isFeatureConfigured,
  isFeatureSwitchedOn,
  listMissingFeatureEnvKeys,
  resolveFeatures,
} from "#features/resolve.js";
import type { FeatureEnvSource, FeatureId, FeatureStatus } from "#features/types.js";

const BILLING_FLAG = "BONDERY_PUBLIC_BILLING_UPGRADES_ENABLED";

function sortNames(names: readonly string[]): string[] {
  return [...names].sort((left, right) => left.localeCompare(right));
}

/** A real operator value for one key: long enough for the Anthropic rule and never a template. */
function realValueFor(key: string): string {
  return `${key.toLowerCase().replaceAll("_", "-")}-real-operator-value`;
}

/** Example value the repository ships for a key, which counts as unset. */
function exampleValueFor(key: string): string {
  const entry = ENV_MANIFEST.find((candidate) => candidate.canonical === key);
  assert.ok(entry, `${key} is not in the env manifest`);
  return entry.exampleValue;
}

/** Env in which every feature holds real values and every operator switch is on. */
function fullyConfiguredEnv(): Record<string, string> {
  const env: Record<string, string> = {};
  for (const id of FEATURE_IDS) {
    const def = FEATURE_REGISTRY[id];
    for (const key of def.requires) {
      env[key] = realValueFor(key);
    }
    if (def.enabledBy) {
      env[def.enabledBy] = "true";
    }
  }
  return env;
}

function statusOf(env: FeatureEnvSource, id: FeatureId): FeatureStatus {
  return resolveFeatures({ entitlements: ALLOW_ALL_ENTITLEMENTS, env })[id];
}

describe("the registry matches the env manifest", () => {
  it("tags every key a feature needs with that feature", () => {
    for (const id of FEATURE_IDS) {
      const def = FEATURE_REGISTRY[id];
      for (const key of [...def.requires, ...(def.enabledBy ? [def.enabledBy] : [])]) {
        const entry = ENV_MANIFEST.find((candidate) => candidate.canonical === key);
        assert.ok(entry, `${key} is not in the env manifest`);
        assert.equal(entry.feature, id, `${key} is not tagged feature: "${id}"`);
      }
    }
  });

  it("leaves every feature key out of the startup required list", () => {
    for (const id of FEATURE_IDS) {
      for (const key of FEATURE_REGISTRY[id].requires) {
        const entry = ENV_MANIFEST.find((candidate) => candidate.canonical === key);
        assert.deepEqual(entry?.requiredIn, [], `${key} must not be requiredIn for startup`);
      }
    }
  });

  it("registers no feature that the product does not serve yet", () => {
    assert.deepEqual(
      [...FEATURE_IDS],
      [
        "address-lookup",
        "ai-chat",
        "analytics",
        "auth-github",
        "auth-linkedin",
        "billing",
        "carddav",
        "csp-reports",
      ],
    );
  });
});

describe("resolveFeatures", () => {
  it("returns a frozen snapshot, and frozen statuses", () => {
    const snapshot = resolveFeatures({
      entitlements: ALLOW_ALL_ENTITLEMENTS,
      env: fullyConfiguredEnv(),
    });
    assert.equal(Object.isFrozen(snapshot), true);
    for (const id of FEATURE_IDS) {
      assert.equal(Object.isFrozen(snapshot[id]), true);
    }
  });

  it("reports available for every feature when the deployment is fully configured", () => {
    const snapshot = resolveFeatures({
      entitlements: ALLOW_ALL_ENTITLEMENTS,
      env: fullyConfiguredEnv(),
    });
    for (const id of FEATURE_IDS) {
      assert.deepEqual(
        { reason: snapshot[id].reason, state: snapshot[id].state },
        { reason: "available", state: "available" },
        id,
      );
      assert.equal(snapshot[id].isConfigured, true, id);
    }
  });

  it("reports unconfigured for every feature on a bare self-host", () => {
    const snapshot = resolveFeatures({ entitlements: ALLOW_ALL_ENTITLEMENTS, env: {} });
    for (const id of FEATURE_IDS) {
      const { enabledBy, isOnByDefault } = FEATURE_REGISTRY[id];
      // A switch that is on by default, such as `csp-reports`, is available with an empty env.
      const offState = enabledBy ? "disabled" : "unconfigured";
      const expected = isOnByDefault ? "available" : offState;
      assert.equal(snapshot[id].state, expected, id);
      // A feature that needs no key, such as `carddav`, is configured whatever the env holds.
      assert.equal(snapshot[id].isConfigured, FEATURE_REGISTRY[id].requires.length === 0, id);
    }
  });

  it("offers CardDAV on a deployment that never set its switch", () => {
    const snapshot = resolveFeatures({ entitlements: ALLOW_ALL_ENTITLEMENTS, env: {} });
    assert.equal(snapshot.carddav.state, "available");
    for (const value of ["true", "1", "", "  "]) {
      const on = resolveFeatures({
        entitlements: ALLOW_ALL_ENTITLEMENTS,
        env: { BONDERY_INFRA_CARDDAV_ENABLED: value },
      });
      assert.equal(on.carddav.state, "available", JSON.stringify(value));
    }
    const off = resolveFeatures({
      entitlements: ALLOW_ALL_ENTITLEMENTS,
      env: { BONDERY_INFRA_CARDDAV_ENABLED: " False " },
    });
    assert.equal(off.carddav.state, "disabled");
  });

  it("keeps a switch that is on by default on until the value is false", () => {
    const key = FEATURE_REGISTRY["csp-reports"].enabledBy as string;
    for (const value of [undefined, "true", "TRUE", "1", "", "  ", "yes"]) {
      const env = value === undefined ? {} : { [key]: value };
      assert.equal(statusOf(env, "csp-reports").state, "available", JSON.stringify(value));
    }
    for (const value of ["false", "FALSE", " false "]) {
      const status = statusOf({ [key]: value }, "csp-reports");
      assert.equal(status.state, "disabled", JSON.stringify(value));
      assert.equal(status.reason, "operator_disabled");
    }
  });

  it("reads no env value of another type", () => {
    // `fastify.config` coerces some keys to numbers and booleans.
    const env = { ...fullyConfiguredEnv(), BONDERY_PRIVATE_MAPS_KEY: 42 };
    assert.equal(statusOf(env, "address-lookup").state, "unconfigured");
  });

  it("carries no env key name in a reason", () => {
    const snapshot = resolveFeatures({ entitlements: ALLOW_ALL_ENTITLEMENTS, env: {} });
    for (const id of FEATURE_IDS) {
      for (const key of FEATURE_REGISTRY[id].requires) {
        assert.equal(snapshot[id].reason.includes(key), false);
      }
    }
  });

  it("never reaches unlicensed, because no feature declares an entitlement", () => {
    const refuseEverything: FeatureEntitlementSource = { has: () => false };
    const snapshot = resolveFeatures({
      entitlements: refuseEverything,
      env: fullyConfiguredEnv(),
    });
    for (const id of FEATURE_IDS) {
      assert.equal(FEATURE_REGISTRY[id].entitlement, undefined, id);
      assert.notEqual(snapshot[id].state, "unlicensed", id);
    }
  });
});

describe("configuration, per feature and per placeholder shape", () => {
  for (const id of FEATURE_IDS) {
    const def = FEATURE_REGISTRY[id];

    for (const key of def.requires) {
      it(`${id} is unconfigured when ${key} is blank`, () => {
        const env = { ...fullyConfiguredEnv(), [key]: "" };
        const status = statusOf(env, id);
        assert.equal(status.state, "unconfigured");
        assert.equal(status.reason, "configuration_missing");
        assert.deepEqual(listMissingFeatureEnvKeys(id, env), [key]);
      });

      it(`${id} is unconfigured when ${key} holds an angle-bracket template`, () => {
        const env = { ...fullyConfiguredEnv(), [key]: "<your-value-here>" };
        assert.equal(statusOf(env, id).reason, "configuration_missing");
      });

      it(`${id} is unconfigured when ${key} still holds the shipped example value`, () => {
        const env = { ...fullyConfiguredEnv(), [key]: exampleValueFor(key) };
        assert.equal(statusOf(env, id).reason, "configuration_missing");
      });
    }
  }

  it("ai-chat is invalid, not missing, when the Anthropic key is too short", () => {
    const env = { ...fullyConfiguredEnv(), BONDERY_PRIVATE_ANTHROPIC_API_KEY: "sk-ant-short" };
    const status = statusOf(env, "ai-chat");
    assert.equal(status.state, "unconfigured");
    assert.equal(status.reason, "configuration_invalid");
    assert.deepEqual(listMissingFeatureEnvKeys("ai-chat", env), []);
  });

  it("applies the Anthropic length rule at forty characters", () => {
    assert.equal(isAnthropicApiKeyUsable(undefined), false);
    assert.equal(isAnthropicApiKeyUsable("sk-ant-<your-anthropic-api-key>"), false);
    assert.equal(isAnthropicApiKeyUsable(`sk-ant-api03-${"a".repeat(26)}`), false);
    assert.equal(isAnthropicApiKeyUsable(`sk-ant-api03-${"a".repeat(27)}`), true);
    assert.equal(isAnthropicApiKeyUsable(` ${"a".repeat(40)} `), true);
  });

  it("needs all five Stripe keys, the publishable key included", () => {
    assert.deepEqual(
      [...FEATURE_REGISTRY.billing.requires],
      [
        "BONDERY_PRIVATE_STRIPE_SECRET_KEY",
        "BONDERY_PRIVATE_STRIPE_WEBHOOK_SECRET",
        "BONDERY_PUBLIC_STRIPE_PUBLISHABLE_KEY",
        "BONDERY_PUBLIC_STRIPE_PRICE_ID_MONTHLY",
        "BONDERY_PUBLIC_STRIPE_PRICE_ID_ANNUAL",
      ],
    );
    const env = { ...fullyConfiguredEnv(), BONDERY_PUBLIC_STRIPE_PUBLISHABLE_KEY: "" };
    assert.equal(isFeatureConfigured("billing", env), false);
    assert.equal(statusOf(env, "billing").state, "unconfigured");
  });
});

describe("the operator switch", () => {
  it("reports billing disabled while the switch is off, whatever the keys hold", () => {
    const env = { ...fullyConfiguredEnv(), [BILLING_FLAG]: "false" };
    const status = statusOf(env, "billing");
    assert.equal(status.state, "disabled");
    assert.equal(status.reason, "operator_disabled");
    // The configuration axis stays true, so the health report still probes Stripe.
    assert.equal(status.isConfigured, true);
  });

  it("treats any value other than true as off", () => {
    for (const value of ["", "false", "1", "TRUE", "yes"]) {
      const env = { ...fullyConfiguredEnv(), [BILLING_FLAG]: value };
      assert.equal(isFeatureSwitchedOn("billing", env), value === "true", value);
    }
  });

  it("reports disabled rather than unconfigured when the switch is off and keys are blank", () => {
    assert.equal(statusOf({ [BILLING_FLAG]: "false" }, "billing").state, "disabled");
  });

  it("counts a feature with no switch as switched on", () => {
    const switchless = FEATURE_IDS.filter((id) => !FEATURE_REGISTRY[id].enabledBy);
    assert.deepEqual(
      switchless.map((id) => isFeatureSwitchedOn(id, {})),
      switchless.map(() => true),
    );
  });
});

describe("getRequiredEnvKeysForEnabledFeatures", () => {
  it("requires every key of a feature the operator switched on", () => {
    const keys = getRequiredEnvKeysForEnabledFeatures({ [BILLING_FLAG]: "true" });
    assert.deepEqual(sortNames(keys), sortNames(FEATURE_REGISTRY.billing.requires));
  });

  it("requires nothing while the switch is off", () => {
    assert.deepEqual(getRequiredEnvKeysForEnabledFeatures({ [BILLING_FLAG]: "false" }), []);
  });

  it("requires nothing on a bare self-host, so the API boots with every key blank", () => {
    assert.deepEqual(getRequiredEnvKeysForEnabledFeatures({}), []);
  });

  it("never requires a key of a feature that has no switch", () => {
    const keys = new Set(getRequiredEnvKeysForEnabledFeatures(fullyConfiguredEnv()));
    const switchlessKeys = FEATURE_IDS.filter((id) => !FEATURE_REGISTRY[id].enabledBy).flatMap(
      (id) => FEATURE_REGISTRY[id].requires,
    );
    assert.deepEqual(
      switchlessKeys.filter((key) => keys.has(key)),
      [],
    );
  });
});
