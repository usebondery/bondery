/**
 * The GitHub and LinkedIn sign-in credentials, read through the `auth-github` and
 * `auth-linkedin` entries.
 *
 * Better Auth is built when its module loads, before Fastify and `fastify.config` exist, so its
 * `socialProviders` can only come from the process environment. The API used to decide "has both
 * a client id and a secret" in `oauth-provider-config.ts`, which was a second definition of
 * configured beside the registry. It now asks this function, which applies the registry rule: a
 * blank value, an angle-bracket template or the shipped example reads as unset, and one half of a
 * pair is not a configured pair.
 *
 * It sits in the registry package for the reason `analytics.ts` does (ADR 0038 section 11): this
 * package is the one place besides `provider-clients.ts` that may read a feature's keys, and
 * `provider-clients.ts` reads `fastify.config` after boot.
 */

import { readEnvString } from "#features/env-source.js";
import { FEATURE_REGISTRY } from "#features/registry.js";
import { isFeatureConfigured } from "#features/resolve.js";
import type { FeatureEnvSource, FeatureId } from "#features/types.js";

/** The sign-in providers a deployment can offer, each backed by one registry entry. */
export type SocialProviderId = "github" | "linkedin";

export const SOCIAL_PROVIDER_FEATURES: Readonly<Record<SocialProviderId, FeatureId>> = {
  github: "auth-github",
  linkedin: "auth-linkedin",
};

/** What Better Auth needs for one provider. Never serialized to a client app. */
export type SocialProviderCredentials = {
  clientId: string;
  clientSecret: string;
};

export type SocialProviderCredentialMap = Partial<
  Record<SocialProviderId, SocialProviderCredentials>
>;

/**
 * The credentials of every provider this environment configures. A provider that is not
 * configured is absent from the map, so Better Auth never registers it.
 *
 * The registry lists a client id first and a secret second for each provider. That order is the
 * contract this function relies on, and the test pins it.
 */
export function resolveSocialProviderCredentials(
  env: FeatureEnvSource,
): SocialProviderCredentialMap {
  const credentials: SocialProviderCredentialMap = {};

  for (const provider of Object.keys(SOCIAL_PROVIDER_FEATURES) as SocialProviderId[]) {
    const feature = SOCIAL_PROVIDER_FEATURES[provider];
    if (!isFeatureConfigured(feature, env)) {
      continue;
    }

    const [idKey, secretKey] = FEATURE_REGISTRY[feature].requires;
    const clientId = idKey ? readEnvString(env, idKey)?.trim() : undefined;
    const clientSecret = secretKey ? readEnvString(env, secretKey)?.trim() : undefined;
    if (clientId && clientSecret) {
      credentials[provider] = { clientId, clientSecret };
    }
  }

  return credentials;
}
