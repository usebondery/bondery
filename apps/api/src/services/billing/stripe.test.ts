import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { configureBilling, getStripeClient } from "./stripe.js";

/** What the webapp waits for an API call. A checkout must answer before that. */
const WEBAPP_TIMEOUT_MS = 30_000;

afterEach(() => {
  configureBilling(null);
});

describe("billing client", () => {
  it("gives up on a silent Stripe within the time the webapp waits", () => {
    configureBilling({
      monthlyPriceId: "price_test",
      secretKey: "sk_test_placeholder",
      webhookSecret: "whsec_test",
    });
    const stripe = getStripeClient();
    assert.ok(stripe);

    const attempts = stripe.getMaxNetworkRetries() + 1;
    const timeoutMs = Number(stripe.getApiField("timeout"));

    assert.equal(attempts * timeoutMs <= WEBAPP_TIMEOUT_MS, true);
  });
});
