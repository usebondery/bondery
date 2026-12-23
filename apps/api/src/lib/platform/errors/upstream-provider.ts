/**
 * Failures that belong to an outside provider, not to Bondery.
 *
 * A provider answers with its own HTTP status. Stripe rejects a bad key with 401 and Anthropic
 * does the same. Those statuses describe the provider's view of our credentials, never the
 * caller's session, so passing one through tells the client the wrong thing: the webapp read a
 * Stripe 401 as its own session ending and sent the user to the login page (GitHub issue #182).
 *
 * The API answers 502 for all of them. Status 401 stays reserved for Bondery sessions.
 *
 * Mapy.com needs no entry here: `lib/integrations/mapy.ts` already logs an upstream failure and
 * returns no result, so nothing escapes to the error handler.
 */

import { APICallError } from "ai";
import Stripe from "stripe";

/** True when the failure came from a provider SDK rather than from Bondery's own code. */
export function isUpstreamProviderError(error: unknown): boolean {
  return error instanceof Stripe.errors.StripeError || APICallError.isInstance(error);
}
