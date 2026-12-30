/**
 * Required API environment variables. One source: the env manifest, plus the feature registry
 * for the keys a switched-on feature makes necessary.
 */

import {
  assertNoEnvProblems,
  type EnvProblem,
  findEnvProblems,
  getRequiredVarsForTarget,
  readEnvCheckSource,
} from "@bondery/helpers/env";
import {
  type FeatureEnvSource,
  getRequiredEnvKeysForEnabledFeatures,
} from "@bondery/helpers/features";

function readEnvironment(): string {
  return process.env["NODE_ENV"] || "development";
}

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
 * Fails the boot with one list of every missing, unsafe or placeholder setting.
 *
 * @param appPath - The API app directory, which holds the local env file for this environment.
 * @returns The problems that do not stop the boot, for the caller to print.
 */
export function assertRequiredEnvAtStartup(appPath: string): EnvProblem[] {
  const environment = readEnvironment();
  const env = readEnvCheckSource({
    appPath,
    environment: environment as "production" | "development",
  });
  return assertNoEnvProblems(
    findEnvProblems({
      env,
      environment,
      extraRequired: getRequiredEnvKeysForEnabledFeatures(env),
      target: "api",
    }),
  );
}

/**
 * Fails `release-migrate` on an unsafe secret, before it changes the database.
 *
 * It ignores missing settings. Compose gives this step only the settings it needs, and an older
 * compose file gives it fewer. The API reports those itself when it starts.
 */
export function assertSafeSecretsBeforeMigration(): void {
  const problems = findEnvProblems({
    env: process.env,
    environment: readEnvironment(),
    target: "api",
  });
  assertNoEnvProblems(problems.filter((problem) => problem.reason !== "missing"));
}
