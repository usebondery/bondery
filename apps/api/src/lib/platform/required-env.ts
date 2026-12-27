/**
 * Required API environment variables. One source: the env manifest, plus the feature registry
 * for the keys a switched-on feature makes necessary.
 */

import {
  assertSecretLength,
  checkEnvVariables,
  getRequiredVarsForTarget,
  readEnvCheckSource,
} from "@bondery/helpers/env";
import {
  type FeatureEnvSource,
  getRequiredEnvKeysForEnabledFeatures,
} from "@bondery/helpers/features";

export function getApiRequiredEnvVars(
  environment: "production" | "development",
): readonly string[] {
  return getRequiredVarsForTarget("api", environment);
}

/**
 * Every variable this boot must have, manifest and registry together.
 *
 * An optional feature's keys are never `requiredIn` the manifest, so a self-hoster boots with
 * all of them blank. They become required the moment the operator switches that feature on: a
 * deployment that sells subscriptions and loses its Stripe secret must stop rather than run
 * with a checkout that cannot work. A feature with no operator switch contributes nothing and
 * never stops a boot. It resolves to `unconfigured` and the API logs one line.
 */
export function getApiStartupRequiredEnvVars(
  env: FeatureEnvSource,
  environment: "production" | "development",
): readonly string[] {
  return [
    ...new Set([
      ...getApiRequiredEnvVars(environment),
      ...getRequiredEnvKeysForEnabledFeatures(env),
    ]),
  ];
}

/**
 * Fails the boot, loudly, when a required variable is missing or the webapp's OAuth client
 * secret is too short.
 *
 * @param appPath - The API app directory, which holds the local env file for this environment.
 */
export function assertRequiredEnvAtStartup(appPath: string): void {
  const environment = (process.env["NODE_ENV"] || "development") as "production" | "development";
  const env = readEnvCheckSource({ appPath, environment });

  checkEnvVariables({
    appPath,
    environment,
    requiredVars: [...getApiStartupRequiredEnvVars(env, environment)],
  });
  assertSecretLength(
    "BONDERY_PRIVATE_WEBAPP_OAUTH_CLIENT_SECRET",
    env["BONDERY_PRIVATE_WEBAPP_OAUTH_CLIENT_SECRET"],
  );
}
