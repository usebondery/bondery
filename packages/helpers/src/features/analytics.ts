/**
 * The PostHog connection, read through the `analytics` entry.
 *
 * The API ships logs and error events to PostHog from two places that start at different
 * times. `instrument.ts` starts log shipping before Fastify, Pino or `fastify.config` exist, so
 * that module can only read the process environment. The capture client starts later and reads
 * the same environment. Both used to name the env keys themselves, which left two more copies of
 * "what makes PostHog configured" beside the registry.
 *
 * They now pass an env object to this function and never name a key. It sits in the registry
 * package, which is the one place besides `provider-clients.ts` that may read a feature's keys
 * (ADR 0038 section 11). It cannot live in `provider-clients.ts`, because that module reads
 * `fastify.config` after boot and imports the Stripe and Anthropic clients.
 */

import { readEnvString } from "#features/env-source.js";
import { POSTHOG_HOST_ENV_KEY, POSTHOG_PROJECT_ENV_KEY } from "#features/registry.js";
import { isFeatureConfigured } from "#features/resolve.js";
import type { FeatureEnvSource } from "#features/types.js";

/** The EU cloud host. A self-hosted PostHog sets its own through the host key. */
export const DEFAULT_POSTHOG_HOST = "https://eu.i.posthog.com";

/** What a PostHog client needs. Never serialized to a client app. */
export type PosthogConnection = {
  host: string;
  projectKey: string;
};

/**
 * The PostHog connection for this environment, or `null` when `analytics` is not configured.
 *
 * `analytics` has no operator switch, so configured and available agree. A blank key, an
 * angle-bracket template or the shipped example all read as not configured, by the same rule
 * every other feature uses.
 */
export function resolvePosthogConnection(env: FeatureEnvSource): PosthogConnection | null {
  if (!isFeatureConfigured("analytics", env)) {
    return null;
  }

  const projectKey = readEnvString(env, POSTHOG_PROJECT_ENV_KEY)?.trim();
  if (!projectKey) {
    return null;
  }

  return {
    host: readEnvString(env, POSTHOG_HOST_ENV_KEY)?.trim() || DEFAULT_POSTHOG_HOST,
    projectKey,
  };
}
