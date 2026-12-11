/**
 * The shared vocabulary of feature availability. See `docs/adr/0038-feature-availability.mdx`.
 *
 * One list per axis, held here because both ends need it: the feature registry in the helpers
 * package resolves these words, and the public endpoint, the webapp runtime config and the
 * clients read them. A second list anywhere is the drift ADR 0038 exists to prevent, so the
 * registry imports these rather than restating them.
 */

/** Every optional feature a deployment may or may not be able to offer, in a stable order. */
export const FEATURE_IDS = [
  "address-lookup",
  "ai-chat",
  "analytics",
  "auth-github",
  "auth-linkedin",
  "billing",
  "carddav",
  "csp-reports",
] as const;

export const FEATURE_STATES = ["available", "disabled", "unconfigured", "unlicensed"] as const;

/**
 * Why a feature is in its state.
 *
 * A reason is one fixed word. It never carries an env key name and never carries an env value,
 * so a resolved feature is safe to send to an unauthenticated caller as it stands.
 */
export const FEATURE_REASONS = [
  "available",
  "configuration_invalid",
  "configuration_missing",
  "license_required",
  "operator_disabled",
] as const;
