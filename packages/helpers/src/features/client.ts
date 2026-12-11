/**
 * Reading a resolved feature list on a client. See ADR 0038 sections 6 and 7.
 *
 * This module is deliberately not part of the registry barrel. The registry resolves features
 * from the environment and reads the env manifest to do it, and none of that may reach a browser
 * bundle. Everything here needs the wire vocabulary and nothing else, so the webapp, the mobile
 * app and the extension can all import it.
 */

import {
  type FeatureAvailability,
  type FeatureId,
  featuresResponseSchema,
} from "@bondery/schemas/features";

/**
 * Parses `GET /features`. Returns `null` when the payload is missing or malformed, so a caller
 * can fail open the way `parseOAuthProvidersResponse` does.
 */
export function parseFeaturesResponse(value: unknown): FeatureAvailability[] | null {
  const parsed = featuresResponseSchema.safeParse(value);
  return parsed.success ? parsed.data.features : null;
}

/** One feature's resolved availability, or `undefined` when the list does not mention it. */
export function findFeatureAvailability(
  features: readonly FeatureAvailability[] | null | undefined,
  id: FeatureId,
): FeatureAvailability | undefined {
  return features?.find((feature) => feature.id === id);
}

/**
 * True unless this deployment said the feature is not available.
 *
 * Fail open, and for the same reason the sign-in providers do: a missing list, an unparseable
 * one, or a deployment that does not know this feature id yet must leave the product working.
 * Only an explicit state other than `available` hides a control. The API refuses the call
 * anyway, so an optimistic client costs one clear error; a pessimistic one would blank the
 * product on a blip.
 */
export function isFeatureAvailable(
  features: readonly FeatureAvailability[] | null | undefined,
  id: FeatureId,
): boolean {
  const found = findFeatureAvailability(features, id);
  return found === undefined || found.state === "available";
}
