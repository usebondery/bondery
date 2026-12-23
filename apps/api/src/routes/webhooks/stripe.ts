/**
 * Stripe webhook handler for Fastify.
 *
 * Receives subscription lifecycle events from Stripe and upserts the local
 * `subscriptions` table accordingly. No JWT/session auth is used — Stripe
 * authenticates every request via webhook signature verification.
 *
 * Raw body preservation is required for signature verification.
 */

import { EXAMPLE_WEBHOOK_ACK_RESPONSE } from "@bondery/schemas/openapi/fixtures/responses";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { FastifyZodOpenApiSchema } from "fastify-zod-openapi";
import type Stripe from "stripe";
import { z } from "zod";
import { badRequest, internal } from "../../lib/platform/errors/http-errors.js";
import { withUnmeteredOkResponse } from "../../lib/platform/openapi/responses.js";
import { registerConfiguredFeatureGate } from "../../lib/platform/require-feature.js";
import { getBilling } from "../../services/billing/stripe.js";
import {
  isStripeWebhookEventProcessed,
  recordStripeWebhookEvent,
} from "../../services/billing/webhook-events.js";
import {
  handleInvoicePaid,
  handleInvoicePaymentFailed,
} from "../../services/billing/webhook-handlers/invoice.js";
import {
  handleCheckoutSessionCompleted,
  upsertSubscriptionFromStripe,
} from "../../services/billing/webhook-handlers/subscription.js";
import { handleTrialWillEnd } from "../../services/billing/webhook-handlers/trial-ending.js";

const webhookAckResponseSchema = z
  .object({
    received: z.boolean().describe("True when the webhook was accepted"),
  })
  .meta({ example: EXAMPLE_WEBHOOK_ACK_RESPONSE });

export async function stripeWebhookRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.addHook("onRoute", (routeOptions) => {
    if (routeOptions.schema) {
      routeOptions.schema.tags = ["Webhooks"];
    }
  });

  /*
   * Gated on the deployment holding real Stripe credentials, and deliberately not on the
   * `billing` state.
   *
   * `BONDERY_PUBLIC_BILLING_UPGRADES_ENABLED` governs whether somebody may buy. An operator who
   * holds real keys and switched it off only to hide the upgrade button still has subscribers,
   * and a cancellation, a failed payment or a plan change has to reach the mirror. Gating this
   * route on the switch would leave those users premium forever and rot the subscription table.
   *
   * A deployment with no real keys answers 404 before the signature check. A 4xx tells Stripe to
   * stop retrying, which is right, because no later retry can succeed. The intentional 500
   * further down is for a handler failure that a retry can still fix.
   */
  registerConfiguredFeatureGate(fastify, "billing");

  fastify.addContentTypeParser("application/json", { parseAs: "buffer" }, (_req, body, done) => {
    done(null, body);
  });

  fastify.post(
    "/",
    {
      config: { rateLimit: false },
      schema: {
        description: "Receive and process a Stripe billing webhook event.",
        response: withUnmeteredOkResponse(webhookAckResponseSchema, "Webhook acknowledged"),
        summary: "Receive a Stripe webhook",
      } satisfies FastifyZodOpenApiSchema,
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      // The gate and the boot wiring read the same `isConfigured`, so an absent handle here
      // means the two disagree. Stripe retries a 500, which is what that fault deserves.
      const billing = getBilling();

      if (!billing) {
        request.log.error("stripe-webhook: no billing credentials on this deployment");
        throw internal("webhook_not_configured");
      }

      const rawBody = request.body as Buffer;
      const signature = request.headers["stripe-signature"];

      if (typeof signature !== "string") {
        throw badRequest("Missing Stripe signature", "bad_request");
      }

      let event: Stripe.Event;
      try {
        event = billing.stripe.webhooks.constructEvent(rawBody, signature, billing.webhookSecret);
      } catch (error) {
        request.log.warn({ err: error }, "stripe-webhook: invalid signature");
        throw badRequest("Invalid webhook signature", "bad_request");
      }

      // Every later log line for this request, including the central "server error"
      // log, carries the Stripe event it belongs to.
      request.log = request.log.child({ stripeEventId: event.id, stripeEventType: event.type });

      if (await isStripeWebhookEventProcessed(event.id)) {
        request.log.info("stripe-webhook: duplicate event — skipping");
        return reply.status(200).send({ received: true });
      }

      request.log.info("stripe-webhook: received event");

      try {
        switch (event.type) {
          case "checkout.session.completed":
            await handleCheckoutSessionCompleted(event.data.object, request.log);
            break;
          case "customer.subscription.created":
          case "customer.subscription.updated":
            await upsertSubscriptionFromStripe(event.data.object, request.log, {
              eventType: event.type,
            });
            break;
          case "customer.subscription.deleted":
            await upsertSubscriptionFromStripe(
              {
                ...event.data.object,
                status: "canceled",
              },
              request.log,
              { eventType: event.type },
            );
            break;
          case "invoice.paid":
            await handleInvoicePaid(event.data.object, request.log);
            break;
          case "invoice.payment_failed":
            await handleInvoicePaymentFailed(event.data.object, request.log);
            break;
          case "customer.subscription.trial_will_end":
            await handleTrialWillEnd(event.data.object, request.log);
            break;
          default:
            break;
        }

        await recordStripeWebhookEvent(event.id, event.type);
      } catch (error) {
        // Handlers acknowledge events that can never be processed, so what reaches here is
        // unknown or transient. Answer 500 so Stripe retries, and keep the cause: the
        // error handler logs it and reports it.
        throw internal("failed_to_process_webhook", error);
      }

      return reply.status(200).send({ received: true });
    },
  );
}
