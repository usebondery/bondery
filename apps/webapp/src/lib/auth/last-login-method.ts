const MAGIC_LINK_VERIFY_ERROR_CODES = new Set([
  "FAILED_TO_CREATE_SESSION",
  "FAILED_TO_CREATE_USER",
  "INVALID_TOKEN",
  "TOKEN_EXPIRED",
  "failed_to_create_session",
  "failed_to_create_user",
]);

function matchesLastMethod(lastMethod: string | null, method: LoginMethod): boolean {
  if (method === "email") {
    return isLastUsedMagicLink(lastMethod);
  }

  if (method === "passkey") {
    return isLastUsedPasskey(lastMethod);
  }

  return isLastUsedOAuthProvider(lastMethod, method);
}

export type LoginMethod = "email" | "github" | "linkedin" | "passkey";

export type AnalyticsLoginMethod = "email" | "oauth_github" | "oauth_linkedin" | "passkey";

/**
 * Better Auth `lastLoginMethod` stores OAuth callback ids (`github`, `linkedin`),
 * `"passkey"` after `/passkey/verify-authentication`, and `"magic-link"` after
 * `/magic-link/verify`.
 */
export function isLastUsedOAuthProvider(
  lastMethod: string | null,
  provider: "github" | "linkedin",
): boolean {
  if (!lastMethod) {
    return false;
  }

  if (provider === "github") {
    return lastMethod === "github";
  }

  return lastMethod === "linkedin" || lastMethod === "linkedin_oidc";
}

export function isLastUsedPasskey(lastMethod: string | null): boolean {
  return lastMethod === "passkey";
}

export function isLastUsedMagicLink(lastMethod: string | null): boolean {
  return lastMethod === "magic-link";
}

/**
 * The one method that stays filled and gets the "Last used" badge. `null` means that
 * all methods are filled: we do not know the last one, or this page does not offer it.
 */
export function resolveFilledLoginMethod(
  lastMethod: string | null,
  offeredMethods: readonly LoginMethod[],
): LoginMethod | null {
  return offeredMethods.find((method) => matchesLastMethod(lastMethod, method)) ?? null;
}

export function isMagicLinkVerifyErrorCode(code: string | null): code is string {
  return Boolean(code && MAGIC_LINK_VERIFY_ERROR_CODES.has(code));
}

export function resolveAnalyticsLoginMethod(
  lastMethod: string | null,
): AnalyticsLoginMethod | undefined {
  if (lastMethod === "magic-link") {
    return "email";
  }

  if (lastMethod === "passkey") {
    return "passkey";
  }

  if (lastMethod === "github") {
    return "oauth_github";
  }

  if (lastMethod === "linkedin" || lastMethod === "linkedin_oidc") {
    return "oauth_linkedin";
  }

  return undefined;
}
