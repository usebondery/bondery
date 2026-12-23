/**
 * What Better Auth is built from: the social credentials and whether email sign-in can send.
 *
 * Which providers exist is the feature registry's decision (`auth-github`, `auth-linkedin`,
 * ADR 0038). This module no longer decides "configured" itself. It asks
 * `resolveSocialProviderCredentials`, which applies the registry rule, so a half-set pair, a
 * blank value or a shipped placeholder leaves a provider out here for the same reason the feature
 * reads `unconfigured` on `GET /features`.
 *
 * Better Auth is built when its module loads, before Fastify and `fastify.config` exist, so the
 * snapshot reads the process environment once. Changing env needs an API restart.
 */
import { resolveSocialProviderCredentials } from "@bondery/helpers/features";
import { emailConfigFromNodeEnv } from "../notifications/transporter.js";
import logger from "../platform/logger.js";

/** Better Auth `socialProviders`: a provider the registry does not configure is absent. */
type OAuthSocialProvidersConfig = ReturnType<typeof resolveSocialProviderCredentials>;

type OAuthProviderSnapshot = {
  /** True when SMTP is configured, so a magic link can be sent. Email has no registry entry. */
  isEmailConfigured: boolean;
  socialProviders: OAuthSocialProvidersConfig;
};

function resolveOAuthProviderSnapshot(env: NodeJS.ProcessEnv = process.env): OAuthProviderSnapshot {
  return {
    isEmailConfigured: emailConfigFromNodeEnv(env) !== null,
    socialProviders: resolveSocialProviderCredentials(env),
  };
}

const snapshot = resolveOAuthProviderSnapshot();

logger.info(
  {
    isEmailConfigured: snapshot.isEmailConfigured,
    socialProviders: Object.keys(snapshot.socialProviders),
  },
  "oauth provider snapshot",
);

/** True when email sign-in can send a magic link on this process. */
export const { isEmailConfigured } = snapshot;

/** Better Auth `socialProviders`. An unconfigured provider is omitted entirely. */
export const oauthSocialProviders = snapshot.socialProviders;

export type { OAuthProviderSnapshot, OAuthSocialProvidersConfig };
export { resolveOAuthProviderSnapshot };
