export {
  DEFAULT_POSTHOG_HOST,
  type PosthogConnection,
  resolvePosthogConnection,
} from "#features/analytics.js";
export {
  ALLOW_ALL_ENTITLEMENTS,
  type FeatureEntitlementSource,
} from "#features/entitlements.js";
export { readEnvString } from "#features/env-source.js";
export {
  FEATURE_IDS,
  FEATURE_REGISTRY,
  getFeatureDef,
  isAnthropicApiKeyUsable,
} from "#features/registry.js";
export {
  getRequiredEnvKeysForEnabledFeatures,
  isFeatureConfigured,
  isFeatureSwitchedOn,
  listMissingFeatureEnvKeys,
  type ResolveFeaturesOptions,
  resolveFeatures,
} from "#features/resolve.js";
export {
  resolveSocialProviderCredentials,
  SOCIAL_PROVIDER_FEATURES,
  type SocialProviderCredentialMap,
  type SocialProviderCredentials,
  type SocialProviderId,
} from "#features/social-providers.js";
export type {
  FeatureDef,
  FeatureEnvSource,
  FeatureId,
  FeatureReason,
  FeatureSnapshot,
  FeatureState,
  FeatureStatus,
  FeatureWhenOff,
} from "#features/types.js";
