/**
 * Boot wiring for the feature registry.
 *
 * The snapshot is resolved once, from the env the process runs on, and decorated onto the
 * Fastify instance as `fastify.features`. Routes, services and the health report read that one
 * snapshot, so `/health` and runtime behavior cannot disagree. A change in env needs a restart,
 * as it does today.
 *
 * See `docs/adr/0038-feature-availability.mdx`.
 */

import {
  ALLOW_ALL_ENTITLEMENTS,
  FEATURE_IDS,
  FEATURE_REGISTRY,
  type FeatureSnapshot,
  type FeatureStatus,
  listMissingFeatureEnvKeys,
  resolveFeatures,
} from "@bondery/helpers/features";
import type { FeatureAvailability } from "@bondery/schemas/features";
import type { AppFastifyInstance } from "./fastify-types.js";

declare module "fastify" {
  interface FastifyInstance {
    /** Which optional features this deployment can offer. Resolved once, at boot, and frozen. */
    features: FeatureSnapshot;
  }
}

/**
 * Resolves the registry against `fastify.config` and decorates the instance.
 *
 * Call it once `@fastify/env` has run, so the snapshot reads the same values a route does,
 * including the ones a local env file supplies.
 *
 * The entitlement source is passed explicitly, although there is one implementation, so the
 * paid-license axis stays visible at the only call site phase 5 has to change.
 */
export function registerFeatures(fastify: AppFastifyInstance): void {
  fastify.decorate(
    "features",
    resolveFeatures({ entitlements: ALLOW_ALL_ENTITLEMENTS, env: fastify.config }),
  );
}

/**
 * Says once, at boot, which optional features this deployment cannot offer.
 *
 * A feature never stops the boot. Only the critical services do, and a feature whose operator
 * switch is on also makes its keys required for the startup env validator, which runs before
 * Fastify. What is left for this log is the two states an operator should know about:
 *
 * - A switch that is on while a key holds a placeholder. The env validator passes a
 *   placeholder, because it only checks for a value, so this is the line that catches it.
 * - A feature with no switch and no keys, which is the ordinary self-host state.
 *
 * The log may name a missing key. It goes to the operator who owns that env file. A
 * `FeatureReason` carries no key name, because it reaches clients.
 */
export function logFeatureAvailability(fastify: AppFastifyInstance): void {
  const unconfiguredWithoutSwitch: FeatureStatus[] = [];

  for (const id of FEATURE_IDS) {
    const status = fastify.features[id];
    if (status.state !== "unconfigured") {
      continue;
    }

    const { enabledBy, requires } = FEATURE_REGISTRY[id];
    if (!enabledBy) {
      const missingKeys = listMissingFeatureEnvKeys(id, fastify.config);
      // One half of a pair, such as a sign-in client id with no secret, is a mistake and not a
      // choice to leave the feature off. A blank feature says nothing more than the summary line.
      if (missingKeys.length > 0 && missingKeys.length < requires.length) {
        fastify.log.warn(
          { feature: id, missingKeys, reason: status.reason },
          `Feature "${id}" is only partly configured, so Bondery offers none of it. Give every key of this feature a real value, or clear them all.`,
        );
        continue;
      }
      unconfiguredWithoutSwitch.push(status);
      continue;
    }

    fastify.log.warn(
      {
        feature: id,
        missingKeys: listMissingFeatureEnvKeys(id, fastify.config),
        reason: status.reason,
      },
      `Feature "${id}" is switched on but not configured, so Bondery offers none of it. Give every key of this feature a real value, or set ${enabledBy}=false.`,
    );
  }

  if (unconfiguredWithoutSwitch.length > 0) {
    fastify.log.info(
      {
        degraded: unconfiguredWithoutSwitch
          .filter((status) => status.whenOff === "degraded")
          .map((status) => status.id),
        hidden: unconfiguredWithoutSwitch
          .filter((status) => status.whenOff === "hidden")
          .map((status) => status.id),
      },
      "Optional features are not configured on this deployment. Bondery hides the features listed under `hidden` and drops the enhanced part of the ones under `degraded`. Nothing else is affected.",
    );
  }
}

/**
 * The snapshot as every client may see it: `id`, `state` and `reason`, and nothing else.
 *
 * A `FeatureStatus` also carries `isConfigured`, which the health report needs and a client must
 * never get. It differs from `state` only when an operator holds real credentials and has
 * switched the feature off, so sending it would tell an anonymous caller whether this deployment
 * holds credentials for Stripe, Mapy or Anthropic. It also carries `whenOff`, which describes
 * what the product does rather than what the deployment can do, and belongs to the registry the
 * clients already compile against.
 *
 * The three fields are therefore named one by one. Spreading a status, or adding a field here
 * because it is convenient, is the leak this function exists to prevent. See ADR 0038 section 6
 * and its phase 1 corrections.
 */
export function toPublicFeatureList(snapshot: FeatureSnapshot): FeatureAvailability[] {
  return FEATURE_IDS.map((id) => ({
    id: snapshot[id].id,
    reason: snapshot[id].reason,
    state: snapshot[id].state,
  }));
}
