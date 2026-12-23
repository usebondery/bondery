import type { FeatureId } from "@bondery/helpers/features";
import { SOCIAL_PROVIDER_FEATURES } from "@bondery/helpers/features";
import { betterAuthPath } from "@bondery/helpers/globals/paths";

function normalizePath(url: string): string {
  const path = url.split("?")[0] ?? url;
  if (path.length > 1 && path.endsWith("/")) {
    return path.slice(0, -1);
  }
  return path;
}

function readProviderFeature(body: unknown): FeatureId | null {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return null;
  }

  const { provider } = body as Record<string, unknown>;
  if (provider === "github" || provider === "linkedin") {
    return SOCIAL_PROVIDER_FEATURES[provider];
  }

  return null;
}

export const BETTER_AUTH_SIGN_IN_SOCIAL_PATH = betterAuthPath("/sign-in/social");
export const BETTER_AUTH_LINK_SOCIAL_PATH = betterAuthPath("/link-social");

/** Better Auth client `signIn.social` / `linkSocial` POST paths under `/auth`. */
export function isSocialOAuthMutationPath(url: string): boolean {
  const path = normalizePath(url);
  return path === BETTER_AUTH_SIGN_IN_SOCIAL_PATH || path === BETTER_AUTH_LINK_SOCIAL_PATH;
}

/**
 * The feature a request needs, when it would start IdP sign-in or link for a provider.
 *
 * It names the feature and decides nothing. The caller asks the registry whether that feature is
 * available, so a provider is on or off by the same rule `GET /features` reports.
 *
 * @returns The `auth-*` feature the body names, or null for any other request.
 */
export function resolveSocialOAuthFeature(
  method: string,
  url: string,
  body: unknown,
): FeatureId | null {
  if (method !== "POST" || !isSocialOAuthMutationPath(url)) {
    return null;
  }

  return readProviderFeature(body);
}
