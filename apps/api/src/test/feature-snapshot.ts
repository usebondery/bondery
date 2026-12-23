/**
 * Feature snapshots for tests that build a bare Fastify instance.
 *
 * `buildApp()` decorates `features` from the environment, and the shared route gate reads it on
 * every request. A test that registers one route plugin on a bare instance must decorate it too,
 * or the gate reads an undefined snapshot and the test fails on the wiring instead of the
 * behaviour it means to check.
 */

import {
  ALLOW_ALL_ENTITLEMENTS,
  FEATURE_IDS,
  FEATURE_REGISTRY,
  type FeatureSnapshot,
  resolveFeatures,
} from "@bondery/helpers/features";

/** A real operator value for one key: never blank and never an angle-bracket template. */
function realValueFor(key: string): string {
  return `${key.toLowerCase().replaceAll("_", "-")}-real-operator-value`;
}

/** Env in which every feature holds real values and every operator switch is on. */
export function fullyConfiguredFeatureEnv(): Record<string, string> {
  const env: Record<string, string> = {};
  for (const id of FEATURE_IDS) {
    const definition = FEATURE_REGISTRY[id];
    for (const key of definition.requires) {
      env[key] = realValueFor(key);
    }
    if (definition.enabledBy) {
      env[definition.enabledBy] = "true";
    }
  }
  return env;
}

/** Resolves a snapshot from one env map, with every entitlement granted. */
export function featureSnapshotFor(env: Record<string, string>): FeatureSnapshot {
  return resolveFeatures({ entitlements: ALLOW_ALL_ENTITLEMENTS, env });
}

/** A snapshot in which every feature is available, for a test about something else. */
export function availableFeatureSnapshot(): FeatureSnapshot {
  return featureSnapshotFor(fullyConfiguredFeatureEnv());
}
