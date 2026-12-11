"use client";

import { findFeatureAvailability, isFeatureAvailable } from "@bondery/helpers/features/client";
import type { FeatureId, FeatureReason, FeatureState } from "@bondery/schemas/features";
import { useWebappRuntimeConfig } from "@/lib/platform/runtimeConfig.client";

export type FeatureAccess = {
  /**
   * True when the feature works on this deployment.
   *
   * False means one of three things, and the UI treats all three the same way: the operator
   * switched the feature off, a key is missing, or the licence does not include it.
   *
   * What false looks like depends on the feature, per ADR 0038 section 7. A hidden feature
   * (`billing`, `ai-chat`) renders no control at all: no menu item, no tab, no button, and no
   * empty state that names it. A disabled control that stays on screen is not acceptable. A
   * degraded feature (`maps`) keeps its base control and drops the enhanced part, so an address
   * field stays and its suggestion dropdown goes.
   */
  isAvailable: boolean;
  /** Why, or `undefined` when this deployment did not report the feature. */
  reason: FeatureReason | undefined;
  /** The resolved state, or `undefined` when this deployment did not report the feature. */
  state: FeatureState | undefined;
};

/**
 * The one hook for "can this deployment do X".
 *
 * It reads the snapshot the API resolved at its boot and the server put in the runtime config,
 * so there is no round trip and no loading state. A feature-specific env read in a component is
 * a defect: ask here instead.
 *
 * `unlicensed` is treated as `disabled`, which hides the feature. No feature declares an
 * `entitlement` yet, so that state is unreachable, and ADR 0038 open question 3 (who may see a
 * locked feature) is unresolved. The locked and upsell UI belongs here when it is answered.
 *
 * Server components call `isDeploymentFeatureAvailable` or `requireDeploymentFeature` instead.
 */
export function useFeature(id: FeatureId): FeatureAccess {
  const { features } = useWebappRuntimeConfig();
  const found = findFeatureAvailability(features, id);

  return {
    isAvailable: isFeatureAvailable(features, id),
    reason: found?.reason,
    state: found?.state,
  };
}
