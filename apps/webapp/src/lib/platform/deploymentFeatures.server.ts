import "server-only";

import { isFeatureAvailable } from "@bondery/helpers/features/client";
import type { WebappRuntimeConfig } from "@bondery/schemas";
import type { FeatureAvailability, FeatureId } from "@bondery/schemas/features";
import { notFound } from "next/navigation";
import { cache } from "react";
import { getDeploymentFeaturesServer } from "@/lib/api/domains/server/features";
import { buildWebappRuntimeConfigFromEnv } from "@/lib/platform/runtimeConfig.server";

/**
 * Which optional features this deployment offers, once per render.
 *
 * `cache` collapses the root layout, a route layout and the runtime-config route into one read
 * per request, and the fetch underneath is cached for a minute across requests.
 *
 * See `docs/adr/0038-feature-availability.mdx` sections 6 and 7.
 */
export const getDeploymentFeatures = cache(
  async (): Promise<FeatureAvailability[] | null> => getDeploymentFeaturesServer(),
);

/**
 * The public runtime config for this render, carrying the deployment's feature snapshot.
 *
 * Server components read `config.features` directly. The browser gets the same list through
 * `window.__BONDERY_RUNTIME_CONFIG__` and reads it with `useFeature`, so nothing in the UI has
 * to fetch availability for itself.
 */
export async function resolveWebappRuntimeConfig(): Promise<WebappRuntimeConfig> {
  const features = await getDeploymentFeatures();
  return buildWebappRuntimeConfigFromEnv(features ?? []);
}

/** True unless this deployment reported the feature as something other than `available`. */
export async function isDeploymentFeatureAvailable(id: FeatureId): Promise<boolean> {
  return isFeatureAvailable(await getDeploymentFeatures(), id);
}

/**
 * The page equivalent of the API's `requireFeature`: a page of a feature this deployment does
 * not offer does not exist.
 *
 * `notFound()` rather than a redirect or an explanation, for the reason ADR 0038 section 7 gives
 * for hiding: a page that names a feature the deployment cannot run is a dead end that reads
 * like a fault. The nav already drops the link, so this catches a bookmark or a typed URL.
 *
 * `unlicensed` is handled here as `disabled` is, which hides it. ADR 0038 open question 3 (who
 * may see a locked feature) is unresolved and no feature declares an `entitlement`, so there is
 * no locked state to build yet. When that question is answered, this function and `useFeature`
 * are the two places that change.
 */
export async function requireDeploymentFeature(id: FeatureId): Promise<void> {
  if (!(await isDeploymentFeatureAvailable(id))) {
    notFound();
  }
}
