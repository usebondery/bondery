import type { FEATURE_IDS, FEATURE_REASONS, FEATURE_STATES } from "#features/constants.js";

/** Every optional feature a deployment may or may not be able to offer. */
export type FeatureId = (typeof FEATURE_IDS)[number];

export type FeatureState = (typeof FEATURE_STATES)[number];

export type FeatureReason = (typeof FEATURE_REASONS)[number];

/**
 * One feature as every client sees it.
 *
 * This is the whole public shape, and it is deliberately narrower than the API's internal
 * `FeatureStatus`. The internal status also carries `isConfigured`, which differs from `state`
 * only when an operator holds real credentials and has switched the feature off. Sending that
 * would tell an anonymous caller whether the operator holds credentials, so the public endpoint
 * maps these three fields by name and never spreads the status object.
 */
export type FeatureAvailability = {
  id: FeatureId;
  reason: FeatureReason;
  state: FeatureState;
};

/** Resource-keyed response of `GET /features`. */
export type FeaturesResponse = {
  features: FeatureAvailability[];
};
