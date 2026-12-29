/**
 * Stripe webhook handler for Fastify.
 *
 * Receives subscription lifecycle events from Stripe and upserts the local
 * `subscriptions` table accordingly. No JWT/session auth is used — Stripe
 * authenticates every request via webhook signature verification.
 *
 * Raw body preservation is required for signature verification.
 */

import { prisma } from "@bondery/db";
import { detachPromise } from "@bondery/helpers/async";
import { EXAMPLE_WEBHOOK_ACK_RESPONSE } from "@bondery/schemas/openapi/fixtures/responses";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { FastifyZodOpenApiSchema } from "fastify-zod-openapi";
import type Stripe from "stripe";
import { z } from "zod";
import { badRequest, internal } from "../../lib/platform/errors/http-errors.js";
import { withUnmeteredOkResponse } from "../../lib/platform/openapi/responses.js";
import { registerConfiguredFeatureGate } from "../../lib/platform/require-feature.js";
import { runInTransaction } from "../../lib/sync/run-in-transaction.js";
import {
  captureSubscriptionCancel,
  captureSubscriptionCreate,
} from "../../services/analytics/billing-events.js";
import { getBilling } from "../../services/billing/stripe.js";
import {
  claimStripeWebhookEvent,
  isStripeWebhookEventProcessed,
  recordStripeWebhookEvent,
} from "../../services/billing/webhook-events.js";
import {
  handleInvoicePaid,
  handleInvoicePaymentFailed,
} from "../../services/billing/webhook-handlers/invoice.js";
import {
  retrieveCheckoutSubscription,
  SubscriptionUserMissingError,
  type SubscriptionWebhookWriteResult,
  upsertSubscriptionFromStripe,
} from "../../services/billing/webhook-handlers/subscription.js";
import { handleTrialWillEnd } from "../../services/billing/webhook-handlers/trial-ending.js";

const webhookAckResponseSchema = z
  .object({
    received: z.boolean().describe("True when the webhook was accepted"),
  })
  .meta({ example: EXAMPLE_WEBHOOK_ACK_RESPONSE });

async function applyWebhookDatabaseWrites(
  tx: typeof prisma,
  event: Stripe.Event,
  checkoutSubscription: Stripe.Subscription | null,
  log: FastifyRequest["log"],
): Promise<SubscriptionWebhookWriteResult> {
  switch (event.type) {
    case "checkout.session.completed":
      if (!checkoutSubscription) {
        return null;
      }
      return upsertSubscriptionFromStripe(tx, checkoutSubscription, log);
    case "customer.subscription.created":
    case "customer.subscription.updated":
      return upsertSubscriptionFromStripe(tx, event.data.object, log, {
        eventType: event.type,
      });
    case "customer.subscription.deleted":
      return upsertSubscriptionFromStripe(
        tx,
        {
          ...event.data.object,
          status: "canceled",
        },
        log,
        { eventType: event.type },
      );
    case "invoice.paid":
      await handleInvoicePaid(tx, event.data.object, log);
      return null;
    case "invoice.payment_failed":
      await handleInvoicePaymentFailed(tx, event.data.object, log);
      return null;
    default:
      return null;
  }
}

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

      request.log.info("stripe-webhook: received event");

      // An email cannot roll back. Claiming the event first would skip a retry after a
      // failed send, so this path keeps the old order: send, mark the row, then record.
      if (event.type === "customer.subscription.trial_will_end") {
        if (await isStripeWebhookEventProcessed(event.id)) {
          request.log.info("stripe-webhook: duplicate event — skipping");
          return reply.status(200).send({ received: true });
        }

        try {
          await handleTrialWillEnd(event.data.object, request.log);
          await recordStripeWebhookEvent(event.id, event.type);
        } catch (error) {
          throw internal("failed_to_process_webhook", error);
        }

        return reply.status(200).send({ received: true });
      }

      let checkoutSubscription: Stripe.Subscription | null = null;
      if (event.type === "checkout.session.completed") {
        try {
          checkoutSubscription = await retrieveCheckoutSubscription(event.data.object, request.log);
        } catch (error) {
          throw internal("failed_to_process_webhook", error);
        }
      }

      let writeResult: SubscriptionWebhookWriteResult;
      try {
        const outcome = await runInTransaction(prisma, async (tx) => {
          const claimed = await claimStripeWebhookEvent(tx, event.id, event.type);
          if (!claimed) {
            return { kind: "duplicate" as const, writeResult: null };
          }
          const result = await applyWebhookDatabaseWrites(
            tx,
            event,
            checkoutSubscription,
            request.log,
          );
          return { kind: "applied" as const, writeResult: result };
        });

        if (outcome.kind === "duplicate") {
          request.log.info("stripe-webhook: duplicate event — skipping");
          return reply.status(200).send({ received: true });
        }
        ({ writeResult } = outcome);
      } catch (error) {
        if (error instanceof SubscriptionUserMissingError) {
          // The account was deleted. Stripe would retry a failure for days and it could never
          // succeed, so the event is acknowledged. The warning is the record of it.
          request.log.warn(
            { userId: error.userId },
            "stripe-webhook: user no longer exists — skipping subscription upsert",
          );
          await recordStripeWebhookEvent(event.id, event.type);
          return reply.status(200).send({ received: true });
        }
        // Handlers acknowledge events that can never be processed, so what reaches here is
        // unknown or transient. Answer 500 so Stripe retries, and keep the cause: the
        // error handler logs it and reports it.
        throw internal("failed_to_process_webhook", error);
      }

      if (writeResult?.analytics === "create") {
        detachPromise(
          captureSubscriptionCreate(
            writeResult.userId,
            writeResult.subscription,
            writeResult.mirror,
          ),
        );
      }
      if (writeResult?.analytics === "cancel") {
        detachPromise(
          captureSubscriptionCancel(
            writeResult.userId,
            writeResult.subscription,
            writeResult.mirror,
          ),
        );
      }

      return reply.status(200).send({ received: true });
    },
  );
}
