import type { FeatureEnvSource } from "#features/types.js";

/**
 * One env value as a string, from any env-shaped source.
 *
 * `process.env`, a parsed env file and `fastify.config` all answer feature questions, and
 * `fastify.config` coerces some keys to numbers and booleans. Every key a feature reads is a
 * string, so a value of another type reads as unset rather than being stringified into a false
 * positive.
 */
export function readEnvString(env: FeatureEnvSource, key: string): string | undefined {
  const value = env[key];
  return typeof value === "string" ? value : undefined;
}
