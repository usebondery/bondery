/**
 * Resolves the registry against one deployment's environment and license.
 *
 * Resolution runs once, at API boot, and the snapshot is frozen. A change in env needs a
 * restart, as it does today. The health report reads the same snapshot, so `/health` and
 * runtime behavior cannot disagree.
 */

import { hasRealEnvValue } from "#env/configured-keys.js";
import type { FeatureEntitlementSource } from "#features/entitlements.js";
import { readEnvString } from "#features/env-source.js";
import { FEATURE_IDS, FEATURE_REGISTRY } from "#features/registry.js";
import type {
  FeatureDef,
  FeatureEnvSource,
  FeatureId,
  FeatureReason,
  FeatureSnapshot,
  FeatureStatus,
} from "#features/types.js";

/** The value an operator switch must hold before its feature counts as on. */
const FLAG_ON = "true";

/** The value that turns a switch that is on by default off. Compared after trim and lowercase. */
const FLAG_OFF = "false";

/**
 * True when the feature has no switch, or has one and the operator left it on.
 *
 * A switch is off until `"true"`, unless the entry sets `isOnByDefault`. Then it is on until
 * `"false"`, and every other value keeps it on.
 */
function isSwitchedOn(def: FeatureDef, env: FeatureEnvSource): boolean {
  if (!def.enabledBy) {
    return true;
  }
  const value = readEnvString(env, def.enabledBy);
  if (def.isOnByDefault) {
    return value?.trim().toLowerCase() !== FLAG_OFF;
  }
  return value === FLAG_ON;
}

/** `undefined` when the configuration passes, otherwise why it does not. */
function findConfigurationFault(
  def: FeatureDef,
  env: FeatureEnvSource,
): "configuration_invalid" | "configuration_missing" | undefined {
  for (const key of def.requires) {
    if (!hasRealEnvValue(key, readEnvString(env, key))) {
      return "configuration_missing";
    }
  }
  if (def.isValid && !def.isValid(env)) {
    return "configuration_invalid";
  }
  return undefined;
}

function buildStatus(
  def: FeatureDef,
  isConfigured: boolean,
  state: FeatureStatus["state"],
  reason: FeatureReason,
): FeatureStatus {
  return Object.freeze({
    id: def.id,
    isConfigured,
    reason,
    state,
    whenOff: def.whenOff,
  });
}

function resolveStatus(
  def: FeatureDef,
  env: FeatureEnvSource,
  entitlements: FeatureEntitlementSource,
): FeatureStatus {
  const fault = findConfigurationFault(def, env);
  const isConfigured = fault === undefined;

  // A feature the operator switched off needs none of its keys, so enablement is read first.
  if (!isSwitchedOn(def, env)) {
    return buildStatus(def, isConfigured, "disabled", "operator_disabled");
  }
  if (fault) {
    return buildStatus(def, isConfigured, "unconfigured", fault);
  }
  if (def.entitlement && !entitlements.has(def.entitlement)) {
    return buildStatus(def, isConfigured, "unlicensed", "license_required");
  }
  return buildStatus(def, isConfigured, "available", "available");
}

export type ResolveFeaturesOptions = {
  /**
   * The license source. There is one implementation today, `ALLOW_ALL_ENTITLEMENTS`, and
   * every caller passes it so the axis stays visible at the call site.
   */
  entitlements: FeatureEntitlementSource;
  env: FeatureEnvSource;
};

/** Resolves every feature into one frozen snapshot. */
export function resolveFeatures({ entitlements, env }: ResolveFeaturesOptions): FeatureSnapshot {
  const snapshot: Partial<Record<FeatureId, FeatureStatus>> = {};
  for (const id of FEATURE_IDS) {
    snapshot[id] = resolveStatus(FEATURE_REGISTRY[id], env, entitlements);
  }
  return Object.freeze(snapshot as FeatureSnapshot);
}

/**
 * The configuration axis for one feature: every required key holds a real value and the
 * per-feature rule passes. It ignores the operator switch and the license.
 *
 * Use it where only configuration is the question, such as "may this process call Stripe at
 * all". Use the snapshot where availability is the question.
 */
export function isFeatureConfigured(id: FeatureId, env: FeatureEnvSource): boolean {
  return findConfigurationFault(FEATURE_REGISTRY[id], env) === undefined;
}

/** True when the feature has no operator switch, or has one and the operator turned it on. */
export function isFeatureSwitchedOn(id: FeatureId, env: FeatureEnvSource): boolean {
  return isSwitchedOn(FEATURE_REGISTRY[id], env);
}

/**
 * The required keys of this feature that hold no real value.
 *
 * Key names stay out of the snapshot, so this reads the env directly. A boot log may name a
 * missing key, because it goes to the operator who owns that env file. An API response must
 * not, which is why a `FeatureReason` carries no name.
 */
export function listMissingFeatureEnvKeys(id: FeatureId, env: FeatureEnvSource): readonly string[] {
  return FEATURE_REGISTRY[id].requires.filter(
    (key) => !hasRealEnvValue(key, readEnvString(env, key)),
  );
}

/**
 * Env keys the startup validator must treat as required, given this environment.
 *
 * The rule from ADR 0038 section 4: a feature that is switched off needs none of its keys, and
 * a feature the operator switched on is required to have them. A feature with no switch
 * (`address-lookup`, `ai-chat`, `analytics`) contributes nothing and never stops a boot. It resolves to
 * `unconfigured`, the API logs one line, and the product hides or degrades it.
 */
export function getRequiredEnvKeysForEnabledFeatures(env: FeatureEnvSource): readonly string[] {
  const keys = new Set<string>();
  for (const id of FEATURE_IDS) {
    const def = FEATURE_REGISTRY[id];
    if (!def.enabledBy || !isSwitchedOn(def, env)) {
      continue;
    }
    for (const key of def.requires) {
      keys.add(key);
    }
  }
  return [...keys];
}
