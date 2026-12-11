/**
 * The feature registry: one entry per optional feature a deployment may offer.
 *
 * Adding a feature is one entry here plus a `feature` tag on its env manifest variables. A
 * feature never grows its own env check in a route, a service or a component.
 *
 * The placeholder rule ("blank, an angle-bracket template, or the shipped example value counts
 * as unset") is not restated here. It lives in `@bondery/helpers/env`, because the
 * "equals the shipped example value" half needs the env manifest. See ADR 0038 section 3.
 */

import { readEnvString } from "#features/env-source.js";
import type { FeatureDef, FeatureEnvSource, FeatureId } from "#features/types.js";

const ANTHROPIC_API_KEY = "BONDERY_PRIVATE_ANTHROPIC_API_KEY";

/**
 * Real Anthropic keys are `sk-ant-api03-…` and much longer than the shipped example
 * `sk-ant-<your-anthropic-api-key>`.
 *
 * The rule used to live in the chat provider while the health report checked only that the key
 * was non-empty, so the two disagreed about the same key. It belongs to the `ai-chat` entry.
 */
const MIN_ANTHROPIC_API_KEY_LENGTH = 40;

/** The PostHog keys. `analytics.ts` reads them, so they are named once and exported. */
export const POSTHOG_PROJECT_ENV_KEY = "BONDERY_PUBLIC_POSTHOG_KEY";
export const POSTHOG_HOST_ENV_KEY = "BONDERY_PUBLIC_POSTHOG_HOST";

/**
 * True when an Anthropic key is long enough to be a real key.
 *
 * Exported so the Anthropic client applies the `ai-chat` entry's own rule rather than a second
 * copy of it.
 */
export function isAnthropicApiKeyUsable(value: string | undefined): boolean {
  return (value ?? "").trim().length >= MIN_ANTHROPIC_API_KEY_LENGTH;
}

/**
 * Every registered feature.
 *
 * `sso` is in ADR 0038 as a future paid feature and is deliberately absent: it does not exist
 * in the product yet, and an entry for it would report a state for something no route serves.
 */
export const FEATURE_REGISTRY: Readonly<Record<FeatureId, FeatureDef>> = Object.freeze({
  /**
   * Mapy.com address lookup: geocoding, suggestions and timezone resolution. Not map display,
   * which draws from OpenFreeMap tiles and needs no credential of ours. See ADR 0038 section 9.
   */
  "address-lookup": {
    id: "address-lookup",
    requires: ["BONDERY_PRIVATE_MAPS_KEY"],
    whenOff: "degraded",
  },
  "ai-chat": {
    id: "ai-chat",
    isValid: (env: FeatureEnvSource): boolean =>
      isAnthropicApiKeyUsable(readEnvString(env, ANTHROPIC_API_KEY)),
    requires: [ANTHROPIC_API_KEY],
    whenOff: "hidden",
  },
  analytics: {
    id: "analytics",
    requires: [POSTHOG_PROJECT_ENV_KEY],
    whenOff: "hidden",
  },
  /**
   * Sign in with GitHub. The pair is the whole configuration: a client id with no secret, or the
   * reverse, resolves to `unconfigured` and offers no button. It has no operator switch, since
   * leaving the keys blank is how a deployment turns it off.
   */
  "auth-github": {
    id: "auth-github",
    requires: [
      "BONDERY_PRIVATE_AUTH_GITHUB_CLIENT_ID",
      "BONDERY_PRIVATE_AUTH_GITHUB_CLIENT_SECRET",
    ],
    whenOff: "hidden",
  },
  /** Sign in with LinkedIn. Same rule as `auth-github`. */
  "auth-linkedin": {
    id: "auth-linkedin",
    requires: [
      "BONDERY_PRIVATE_AUTH_LINKEDIN_CLIENT_ID",
      "BONDERY_PRIVATE_AUTH_LINKEDIN_CLIENT_SECRET",
    ],
    whenOff: "hidden",
  },
  billing: {
    enabledBy: "BONDERY_PUBLIC_BILLING_UPGRADES_ENABLED",
    id: "billing",
    /**
     * All five Stripe keys, not the four server keys the old health check read. The webapp
     * needs the publishable key to mount embedded Checkout, so a deployment holding only the
     * server keys offers an upgrade button that cannot work.
     */
    requires: [
      "BONDERY_PRIVATE_STRIPE_SECRET_KEY",
      "BONDERY_PRIVATE_STRIPE_WEBHOOK_SECRET",
      "BONDERY_PUBLIC_STRIPE_PUBLISHABLE_KEY",
      "BONDERY_PUBLIC_STRIPE_PRICE_ID_MONTHLY",
      "BONDERY_PUBLIC_STRIPE_PRICE_ID_ANNUAL",
    ],
    whenOff: "hidden",
  },
  /**
   * CardDAV contact sync. It needs no outside credential, so the operator switch is its whole
   * configuration. No `entitlement`: every deployment offers it to every user, with no license. The
   * `/dav/*` routes mount only when this reads `available`.
   *
   * The switch is on by default: CardDAV is free for everyone, so a deployment that never set the
   * variable still offers it. It is the incident kill switch, and `false` turns it off.
   */
  carddav: {
    enabledBy: "BONDERY_INFRA_CARDDAV_ENABLED",
    id: "carddav",
    isOnByDefault: true,
    requires: [],
    whenOff: "hidden",
  },
  /**
   * Browser CSP violation reports: the `Reporting-Endpoints` header the webapp and the website
   * send, and the API route that receives them. The report URL derives from the API URL, so it
   * needs no key of its own.
   *
   * The switch is on by default, which is why it has its own flag on the entry: a self-host
   * install turns collection off with `false`, and a lost variable must not do it by accident.
   * Reports go to PostHog. Without the `analytics` feature the endpoint accepts and drops them.
   */
  "csp-reports": {
    enabledBy: "BONDERY_PUBLIC_CSP_REPORT_ENABLED",
    id: "csp-reports",
    isOnByDefault: true,
    requires: [],
    whenOff: "hidden",
  },
} satisfies Record<FeatureId, FeatureDef>);

/**
 * Every feature id, in a stable order, so a boot log, a client and a docs page agree.
 *
 * The list is the one in `@bondery/schemas/features`, because clients read the same ids. A
 * registry entry that is missing from it, or an id with no entry, fails the `satisfies` above.
 */
export { FEATURE_IDS } from "@bondery/schemas/features";

export function getFeatureDef(id: FeatureId): FeatureDef {
  return FEATURE_REGISTRY[id];
}
