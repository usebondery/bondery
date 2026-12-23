/**
 * Types for the feature availability registry. See `docs/adr/0038-feature-availability.mdx`.
 *
 * Three axes decide whether a deployment may offer an optional feature:
 *
 * - Configuration: do the env keys the feature needs hold real operator values?
 * - Enablement: did the operator turn the feature on, where a feature has a switch?
 * - Paid license: does the deployment's license include the feature?
 *
 * A feature is `available` only when all three pass.
 */

import type { FeatureId, FeatureReason, FeatureState } from "@bondery/schemas/features";

/**
 * The vocabulary of all three axes lives in `@bondery/schemas/features`, because the resolved
 * words reach unauthenticated clients and the wire type belongs in the schemas package. The
 * registry imports them rather than restating them, so there is one list and not two.
 *
 * A `FeatureReason` is one fixed word. It never carries an env key name and never carries an env
 * value, so a snapshot is safe to send to a client as it stands. The boot log names the missing
 * keys instead, through `listMissingFeatureEnvKeys`, which reads the env the API runs on and
 * never travels over the wire.
 */
export type { FeatureId, FeatureReason, FeatureState } from "@bondery/schemas/features";

/** What the product does for a user when a feature is not available. */
export type FeatureWhenOff = "degraded" | "hidden";

/**
 * Any env-shaped source the registry can read: `process.env`, `fastify.config`, a parsed env
 * file, or a plain object in a test. `fastify.config` coerces a few keys to numbers and
 * booleans, so values arrive as `unknown` and are narrowed per read.
 */
export type FeatureEnvSource = {
  readonly [key: string]: unknown;
};

/** One registry entry. The registry is the only place a feature's rules live. */
export type FeatureDef = {
  id: FeatureId;
  /** Canonical env keys that must hold real values. Names come from the env manifest. */
  requires: readonly string[];
  /** What the product does when the feature is not available. Drives the docs matrix. */
  whenOff: FeatureWhenOff;
  /**
   * Canonical env key for the operator switch. Unless `isOnByDefault` is set, a feature with a
   * switch is off until the value is `"true"`.
   */
  enabledBy?: string;
  /**
   * The switch is on until the operator sets it to `"false"`. A missing or blank value, and any
   * other value, leave the feature on, so a lost variable cannot silently turn collection off.
   * Meaningful only with `enabledBy`.
   */
  isOnByDefault?: boolean;
  /** Entitlement key checked by the license source. Absent means no license needed. */
  entitlement?: string;
  /**
   * Extra per-feature rule, beyond "every required key holds a real value". It runs only after
   * the `requires` check passes, so it may read those keys and expect a value.
   *
   * This is the ADR's `validate` hook. A per-feature rule that used to live in a route or a
   * service belongs here, so every reader reaches the same verdict.
   */
  isValid?: (env: FeatureEnvSource) => boolean;
};

/** One feature's resolved availability. Carries no env key name and no env value. */
export type FeatureStatus = {
  id: FeatureId;
  /**
   * The configuration axis on its own: every required key holds a real value and the
   * per-feature rule passes.
   *
   * It differs from `state` only for a feature the operator switched off, which reports
   * `disabled` whether or not its keys are set. The health report needs that axis, because a
   * configured integration that fails its probe is a degraded deployment even while the
   * operator keeps the feature off.
   */
  isConfigured: boolean;
  reason: FeatureReason;
  state: FeatureState;
  whenOff: FeatureWhenOff;
};

/** Every feature's status, resolved once at boot and frozen. */
export type FeatureSnapshot = {
  readonly [Id in FeatureId]: FeatureStatus;
};
