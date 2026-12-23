/**
 * The one place that turns the feature snapshot into provider credentials.
 *
 * ADR 0038 section 5 asks services never to read a feature's env keys. They cannot read them
 * from the snapshot either, because a `FeatureStatus` deliberately carries no key name and no
 * value: phase 3 serializes it to unauthenticated clients. So the keys are read once here, at
 * boot, beside the snapshot that decides whether they may be used, and each client is handed
 * either its credentials or `null`.
 *
 * A client that holds `null` reports it as `null` to its callers. No service throws because a
 * self-hoster did not buy a Mapy.com key.
 *
 * Called from `buildApp` right after `registerFeatures`, so the values match the snapshot the
 * routes read and the health report publishes.
 */

import { configureMapsClient } from "../../lib/integrations/mapy-client.js";
import type { AppFastifyInstance } from "../../lib/platform/fastify-types.js";
import { configureBilling } from "../billing/stripe.js";
import { configureChatProvider } from "../chat/provider.js";

export function configureProviderClients(fastify: AppFastifyInstance): void {
  const { config, features } = fastify;

  /*
   * Billing follows the configuration axis, not availability, on purpose. An operator who holds
   * real Stripe keys and switches in-app upgrades off still needs account deletion to cancel a
   * live subscription at Stripe. The routes are the layer that refuses, through
   * `requireFeature("billing")`, and they check availability.
   */
  configureBilling(
    features.billing.isConfigured
      ? {
          monthlyPriceId: config.BONDERY_PUBLIC_STRIPE_PRICE_ID_MONTHLY,
          secretKey: config.BONDERY_PRIVATE_STRIPE_SECRET_KEY,
          webhookSecret: config.BONDERY_PRIVATE_STRIPE_WEBHOOK_SECRET,
        }
      : null,
  );

  // Address lookup and AI chat have no operator switch, so availability and configuration
  // agree. Reading `state` keeps them on the same rule as every gated route.
  configureMapsClient(
    features["address-lookup"].state === "available"
      ? {
          apiKey: config.BONDERY_PRIVATE_MAPS_KEY,
          baseUrl: config.BONDERY_PUBLIC_MAPS_URL,
        }
      : null,
  );

  configureChatProvider(
    features["ai-chat"].state === "available"
      ? config.BONDERY_PRIVATE_ANTHROPIC_API_KEY.trim()
      : null,
  );
}
