/**
 * Subscription Checkout Route
 *
 * POST /api/subscriptions/checkout
 *
 * Creates a Stripe embedded Checkout session for the authenticated user.
 * Returns the client secret for initEmbeddedCheckout on the web client.
 */

import { WEBAPP_ROUTES } from "@bondery/helpers";
import { IDEMPOTENCY_KEY_HEADER } from "@bondery/helpers/globals/paths";
import { conflictResponse } from "@bondery/schemas/http/responses";
import { EXAMPLE_CHECKOUT_RESPONSE } from "@bondery/schemas/openapi/fixtures/responses";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { FastifyZodOpenApiSchema } from "fastify-zod-openapi";
import { z } from "zod";
import { getAuth } from "../../lib/platform/auth/strategies.js";
import { conflict, internal } from "../../lib/platform/errors/http-errors.js";
import {
  readValidIdempotencyKey,
  stripeIdempotencyKey,
} from "../../lib/platform/idempotency-policy.js";
import { withOkResponse } from "../../lib/platform/openapi/responses.js";
import { registerFeatureGate } from "../../lib/platform/require-feature.js";
import { getBilling } from "../../services/billing/stripe.js";
import { getUserSubscription } from "../../services/billing/subscription.js";

const checkoutResponseSchema = z
  .object({
    clientSecret: z.string().describe("Stripe Checkout client secret for the payment session"),
  })
  .meta({ example: EXAMPLE_CHECKOUT_RESPONSE });

export async function subscriptionCheckoutRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.addHook("onRoute", (routeOptions) => {
    if (routeOptions.schema) {
      routeOptions.schema.tags = ["Subscriptions"];
    }
  });

  registerFeatureGate(fastify, "billing");

  fastify.post(
    "/",
    {
      schema: {
        description:
          "Create a Stripe embedded Checkout session for upgrade (monthly plan; change billing in Stripe portal).",
        response: {
          ...withOkResponse(checkoutResponseSchema, "Checkout session client secret"),
          ...conflictResponse,
        },
        summary: "Start checkout",
      } satisfies FastifyZodOpenApiSchema,
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { user } = getAuth(request);

      // The route is gated on `billing`, so an absent handle here means the boot wiring and the
      // snapshot disagree. It is a server fault, not a request the caller can fix.
      const billing = getBilling();
      if (!billing) {
        request.log.error("Checkout reached Stripe with no billing credentials on this deployment");
        throw internal("checkout_not_configured");
      }

      const existing = await getUserSubscription(user.id);

      if (existing?.status === "active" || existing?.status === "canceling") {
        throw conflict("AlreadySubscribed", "conflict");
      }

      const returnUrl = `${fastify.config.BONDERY_PUBLIC_WEBAPP_URL}${WEBAPP_ROUTES.SETTINGS_SUBSCRIPTION}?checkout=success`;

      const clientKey = readValidIdempotencyKey(
        request.headers[IDEMPOTENCY_KEY_HEADER.toLowerCase()],
      );

      try {
        const session = await billing.stripe.checkout.sessions.create(
          {
            allow_promotion_codes: true,
            customer_email: user.email,
            line_items: [{ price: billing.monthlyPriceId, quantity: 1 }],
            metadata: {
              bondery_user_id: user.id,
            },
            mode: "subscription",
            return_url: returnUrl,
            subscription_data: {
              metadata: {
                bondery_user_id: user.id,
              },
              trial_period_days: 15,
            },
            ui_mode: "embedded_page",
          },
          clientKey ? { idempotencyKey: stripeIdempotencyKey(user.id, clientKey) } : undefined,
        );

        if (!session.client_secret) {
          throw new Error("Stripe checkout session missing client_secret");
        }

        return reply.send({ clientSecret: session.client_secret });
      } catch (error) {
        request.log.error(
          { err: error, userId: user.id },
          "Failed to create Stripe checkout session",
        );
        throw internal("failed_to_create_checkout_session", error);
      }
    },
  );
}
