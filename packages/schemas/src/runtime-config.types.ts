import type { FeatureAvailability } from "#features/types.js";

/** Public runtime configuration for the webapp (no secrets). */
export interface WebappRuntimeConfig {
  apiBaseUrl: string;
  /**
   * Which optional features this deployment can offer, as the API resolved them at its boot.
   *
   * Server components read this instead of calling the features endpoint again, and the browser
   * reads the same list through `useFeature`. It holds the public three fields only: no env key
   * name, no env value, and not the API's internal `isConfigured`.
   */
  features: FeatureAvailability[];
  gitSha?: string;
  posthogHost?: string;
  posthogKey?: string;
  runtimeConfigVersion: 1;
  stripePublishableKey?: string;
  version?: string;
  webappUrl: string;
  websiteUrl: string;
}
