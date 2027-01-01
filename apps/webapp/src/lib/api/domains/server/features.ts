import "server-only";

import { API_ROUTES } from "@bondery/helpers/globals/paths";
import type { FeatureAvailability } from "@bondery/schemas/features";
import { featuresResponseSchema } from "@bondery/schemas/features";
import { serverApiJsonOrNull } from "@/lib/api/server";

/**
 * Which optional features this deployment can offer, from the API's boot snapshot.
 *
 * The webapp container holds none of the keys the registry reads: Compose gives the Stripe
 * secret, the Mapy key and the Anthropic key to the API only. So the webapp cannot resolve
 * features for itself and asks the one process that can.
 *
 * `revalidate: 60` matches the API's `Cache-Control: max-age=60`, and the snapshot is frozen
 * until the API restarts, so a minute of staleness costs nothing. Next caches the 2xx across
 * visitors; a miss stays uncached, so a blip cannot stick.
 *
 * Fail open on `null`, like `getOAuthProvidersServer`: `isFeatureAvailable` hides a control only
 * on an explicit state, and the login page must render while the API is unreachable. No session
 * is sent and no transport policy runs, because the endpoint is public and a sign-in page reads
 * it before a session exists.
 */
export async function getDeploymentFeaturesServer(): Promise<FeatureAvailability[] | null> {
  const raw = await serverApiJsonOrNull(API_ROUTES.FEATURES, featuresResponseSchema, undefined, {
    next: { revalidate: 60 },
    transportPolicy: false,
  });
  return raw?.features ?? null;
}
