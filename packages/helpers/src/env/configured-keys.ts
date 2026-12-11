/**
 * Is an optional integration key really configured?
 *
 * Every shipped example file holds template values such as `sk_live_<your-stripe-secret-key>`.
 * An operator who copies an example and leaves a key untouched has not configured that
 * integration, so each check must read such a value as unset. When a placeholder counts as a
 * real key, the API calls the provider with it, the provider answers 401, and the client reads
 * that 401 as its own session ending (GitHub issue #182).
 *
 * One rule lives here, so every reader agrees about what "configured" means. It lives beside the
 * manifest rather than in the feature registry, because the "equals the shipped example value"
 * half needs `ENV_MANIFEST`. Which keys a feature needs is the registry's answer, in
 * `packages/helpers/src/features`; whether one key holds a real value is this module's.
 */

import { ENV_MANIFEST } from "#env/manifest.js";

/** Manifest example for a canonical key. An unknown key has no example to compare against. */
function manifestExampleValue(canonical: string): string {
  return ENV_MANIFEST.find((entry) => entry.canonical === canonical)?.exampleValue ?? "";
}

/**
 * True when the value is blank, an angle-bracket template, or the manifest example itself.
 *
 * @param value - The operator value, from `process.env` or a parsed env file.
 * @param exampleValue - The manifest `exampleValue` for the same key.
 */
export function isPlaceholderEnvValue(value: string | undefined, exampleValue: string): boolean {
  if (!value) {
    return true;
  }
  const trimmed = value.trim();
  if (!trimmed || trimmed === exampleValue) {
    return true;
  }
  return trimmed.includes("<") && trimmed.includes(">");
}

/** True when the key holds a real operator value rather than a blank or a shipped placeholder. */
export function hasRealEnvValue(canonical: string, value: string | undefined): boolean {
  return !isPlaceholderEnvValue(value, manifestExampleValue(canonical));
}
