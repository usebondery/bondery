import { assertNoEnvProblems, findEnvProblems } from "@bondery/helpers/env/find-env-problems";
import { type WebappRuntimeConfig, webappRuntimeConfigSchema } from "@bondery/schemas";
import type { FeatureAvailability } from "@bondery/schemas/features";
import { normalizeApiBaseUrl } from "@/lib/api/resolveServerApiUrl";
import { WEBAPP_RUNTIME_ENV } from "@/lib/platform/runtimeConfig.env";

/**
 * Read env at runtime. Never use literal `process.env.NEXT_PUBLIC_*` — Next.js inlines those at build time.
 */
function runtimeEnv(name: string): string | undefined {
  const value = process.env[name];
  return value === "" ? undefined : value;
}

function requireValue(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

/**
 * Startup validation runs before the server takes requests and before internal API TLS trust is
 * installed, so it cannot ask the API which features this deployment offers. It validates the
 * env half of the config, which is all it is for. Every rendered config carries the real list.
 */
const NO_FEATURES_AT_STARTUP: readonly FeatureAvailability[] = [];

/**
 * The public URLs this deployment serves, read from env alone.
 *
 * A redirect, a robots file or an error body needs these and nothing else. They are a separate
 * read so such a caller does not have to assemble the whole public config, which now also
 * carries the feature snapshot and so needs the API.
 */
export type WebappPublicUrls = Pick<WebappRuntimeConfig, "apiBaseUrl" | "webappUrl" | "websiteUrl">;

export function readWebappPublicUrls(): WebappPublicUrls {
  return {
    apiBaseUrl: normalizeApiBaseUrl(
      requireValue(WEBAPP_RUNTIME_ENV.apiUrl, runtimeEnv(WEBAPP_RUNTIME_ENV.apiUrl)),
    ),
    webappUrl: requireValue(WEBAPP_RUNTIME_ENV.webappUrl, runtimeEnv(WEBAPP_RUNTIME_ENV.webappUrl)),
    websiteUrl: requireValue(
      WEBAPP_RUNTIME_ENV.websiteUrl,
      runtimeEnv(WEBAPP_RUNTIME_ENV.websiteUrl),
    ),
  };
}

/**
 * The public runtime config.
 *
 * `features` is the API's boot snapshot, which the caller fetches with
 * `getDeploymentFeaturesServer`. It is a parameter rather than another env read because the
 * webapp container holds none of the keys the feature registry reads.
 */
export function buildWebappRuntimeConfigFromEnv(
  features: readonly FeatureAvailability[],
): WebappRuntimeConfig {
  const config = {
    ...readWebappPublicUrls(),
    features: [...features],
    gitSha: runtimeEnv("BONDERY_INFRA_GIT_SHA"),
    posthogHost: runtimeEnv(WEBAPP_RUNTIME_ENV.posthogHost),
    posthogKey: runtimeEnv(WEBAPP_RUNTIME_ENV.posthogKey),
    runtimeConfigVersion: 1,
    stripePublishableKey: runtimeEnv(WEBAPP_RUNTIME_ENV.stripePublishableKey),
    version: runtimeEnv("BONDERY_INFRA_VERSION") ?? runtimeEnv("npm_package_version"),
  };

  return webappRuntimeConfigSchema.parse(config);
}

/** Fails with one list of every missing, unsafe or placeholder setting. */
export function validateWebappRuntimeConfigAtStartup(): WebappRuntimeConfig {
  assertNoEnvProblems(
    findEnvProblems({
      env: process.env,
      environment: process.env["NODE_ENV"] ?? "development",
      target: "webapp",
    }),
  );
  return buildWebappRuntimeConfigFromEnv(NO_FEATURES_AT_STARTUP);
}

/** Canonical public origin for redirects (uses BONDERY_PUBLIC_WEBAPP_URL, not request host). */
export function getWebappPublicOrigin(urls: Pick<WebappPublicUrls, "webappUrl">): string {
  return new URL(urls.webappUrl).origin;
}
