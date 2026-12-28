import { assertSecretLength } from "@bondery/helpers/env/secret-length";
import { type WebappRuntimeConfig, webappRuntimeConfigSchema } from "@bondery/schemas";
import type { FeatureAvailability } from "@bondery/schemas/features";
import { normalizeApiBaseUrl } from "@/lib/api/resolveServerApiUrl";
import {
  WEBAPP_RUNTIME_BUILD_PLACEHOLDERS,
  WEBAPP_RUNTIME_ENV,
  WEBAPP_SECRET_ENV,
} from "@/lib/platform/runtimeConfig.env";

const LOCALHOST_OR_LOOPBACK = /localhost|127\.0\.0\.1/iu;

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

function assertProductionRuntimeConfig(config: WebappPublicUrls): void {
  const errors: string[] = [];

  if (config.apiBaseUrl === WEBAPP_RUNTIME_BUILD_PLACEHOLDERS.apiUrl) {
    errors.push(`${WEBAPP_RUNTIME_ENV.apiUrl} is still the Docker build placeholder`);
  }

  if (config.webappUrl === WEBAPP_RUNTIME_BUILD_PLACEHOLDERS.webappUrl) {
    errors.push(`${WEBAPP_RUNTIME_ENV.webappUrl} is still the Docker build placeholder`);
  }

  if (config.websiteUrl === WEBAPP_RUNTIME_BUILD_PLACEHOLDERS.websiteUrl) {
    errors.push(`${WEBAPP_RUNTIME_ENV.websiteUrl} is still the Docker build placeholder`);
  }

  if (LOCALHOST_OR_LOOPBACK.test(config.webappUrl)) {
    errors.push(`${WEBAPP_RUNTIME_ENV.webappUrl} must not point at localhost in production`);
  }

  if (errors.length > 0) {
    const details = errors.map((message) => `- ${message}`).join("\n");
    throw new Error(`Invalid webapp runtime config:\n${details}`);
  }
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

/**
 * Fail fast on boot when production container env is missing or still uses build placeholders, or
 * when a secret is too short.
 */
export function validateWebappRuntimeConfigAtStartup(): WebappRuntimeConfig {
  const config = buildWebappRuntimeConfigFromEnv(NO_FEATURES_AT_STARTUP);

  if (process.env["NODE_ENV"] === "production") {
    assertProductionRuntimeConfig(config);
  }

  for (const name of WEBAPP_SECRET_ENV) {
    assertSecretLength(name, runtimeEnv(name));
  }

  return config;
}

/** Canonical public origin for redirects (uses BONDERY_PUBLIC_WEBAPP_URL, not request host). */
export function getWebappPublicOrigin(urls: Pick<WebappPublicUrls, "webappUrl">): string {
  return new URL(urls.webappUrl).origin;
}
