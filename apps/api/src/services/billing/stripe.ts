/**
 * Everything billing needs from Stripe, handed over once at boot.
 *
 * The module reads no environment variable. `configureBilling` is called from the boot wiring
 * with the values the feature snapshot says this deployment holds, so there is one answer to
 * "may this process call Stripe" and it is the registry's (ADR 0038 section 5).
 *
 * A deployment with no Stripe keys leaves the handle `null`. That is an ordinary, documented
 * state on self-host, not a failure, so the accessors report it as `null` rather than throwing.
 * Every call site then says in plain code what it does without billing: the gated routes never
 * reach it, the webhook refuses, the sync skips, and account deletion logs and moves on.
 */

import Stripe from "stripe";

/** Stripe version this API is written against. A bump is a deliberate, tested change. */
const STRIPE_API_VERSION = "2026-12-16.endive";

/**
 * Limits for one Stripe call. The library waits 80 s and tries three times by default, so a slow
 * Stripe would hold a checkout request for minutes. Two attempts of 15 s fit in the 30 s that the
 * webapp waits.
 */
const STRIPE_REQUEST_LIMITS = { maxNetworkRetries: 1, timeout: 15_000 };

/** The Stripe values this deployment holds. Comes from the boot wiring, never from env here. */
type BillingCredentials = {
  /** Price the embedded Checkout session is created for. */
  monthlyPriceId: string;
  secretKey: string;
  /** Secret the webhook route verifies Stripe's signature with. */
  webhookSecret: string;
};

/** What a caller gets when billing is configured: the client plus the ids that go with it. */
type BillingHandle = {
  monthlyPriceId: string;
  stripe: Stripe;
  webhookSecret: string;
};

let handle: BillingHandle | null = null;

export type { BillingCredentials, BillingHandle };

/**
 * Hands billing its Stripe credentials, or `null` when this deployment has none.
 *
 * Called once at boot, after the env plugin and the feature snapshot. Tests call it to put a
 * deployment in a known state.
 */
export function configureBilling(credentials: BillingCredentials | null): void {
  handle = credentials
    ? {
        monthlyPriceId: credentials.monthlyPriceId,
        stripe: new Stripe(credentials.secretKey, {
          ...STRIPE_REQUEST_LIMITS,
          apiVersion: STRIPE_API_VERSION,
        }),
        webhookSecret: credentials.webhookSecret,
      }
    : null;
}

/** Stripe client, price id and webhook secret, or `null` when billing is not configured. */
export function getBilling(): BillingHandle | null {
  return handle;
}

/**
 * The Stripe client, or `null` when billing is not configured on this deployment.
 *
 * For the call sites that need only the client. A `null` here is never an error to report to a
 * user: it means this deployment does not do billing.
 */
export function getStripeClient(): Stripe | null {
  return handle?.stripe ?? null;
}
