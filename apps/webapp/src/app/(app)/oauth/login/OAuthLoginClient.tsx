"use client";

import { getAuthUserFacingError } from "@bondery/helpers/api";
import { detachPromise } from "@bondery/helpers/async";
import { WEBAPP_ROUTES } from "@bondery/helpers/globals/paths";
import { errorNotificationTemplate } from "@bondery/mantine-next";
import type { OAuthProvidersBitmap } from "@bondery/schemas/oauth-providers";
import { notifications } from "@mantine/notifications";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { type LoginBusyAction, SocialLoginCard } from "@/components/auth/SocialLoginCard";
import { isOAuthAuthorizationServerError } from "@/lib/auth/authorization-server-error";
import { createWebappAuthClient } from "@/lib/auth/client";
import { setLocalePreferencesCookie } from "@/lib/auth/detectLocale";
import { magicLinkResultNavigates } from "@/lib/auth/magic-link-result";
import { buildOAuthLoginMagicLinkUrls } from "@/lib/auth/magic-link-urls";
import { notifyPasskeyLoginError } from "@/lib/auth/notify-passkey-login-error";
import { useOAuthConnectAppName } from "@/lib/auth/oauth-client-display-hook";
import { useCommonTranslations, useLoginPageTranslations } from "@/lib/i18n/generated/hooks";
import { useWebappRuntimeConfig } from "@/lib/platform/runtimeConfig.client";

type OAuthLoginClientProps = {
  chromeExtensionClientId: string;
  lastUsedLoginMethod: string | null;
  oauthProviders: OAuthProvidersBitmap | null;
  webappClientId: string;
};

/**
 * Authorization-server login gate — see page.tsx for why this is deliberately
 * independent of the webapp's own session. Sign-in buttons are hidden when
 * the query is an authorization-server client/redirect error; never redirect
 * based on any pre-existing webapp state.
 */
export function OAuthLoginClient({
  chromeExtensionClientId,
  lastUsedLoginMethod,
  oauthProviders,
  webappClientId,
}: OAuthLoginClientProps) {
  const t = useLoginPageTranslations();
  const tCommon = useCommonTranslations();
  const [busyAction, setBusyAction] = useState<LoginBusyAction>(null);
  const runtimeConfig = useWebappRuntimeConfig();
  const authClient = createWebappAuthClient(runtimeConfig);
  const { webappUrl, websiteUrl } = runtimeConfig;
  const origin = typeof window === "undefined" ? webappUrl : window.location.origin;
  const search = typeof window === "undefined" ? "" : window.location.search;
  const magicLinkUrls = buildOAuthLoginMagicLinkUrls(origin, search);
  const oauthLoginFallback = `${origin}${WEBAPP_ROUTES.OAUTH_LOGIN}${search}`;
  const searchParams = useSearchParams();
  const connectApp = useOAuthConnectAppName({
    apiBaseUrl: runtimeConfig.apiBaseUrl,
    firstPartyIds: { chromeExtensionClientId, webappClientId },
    // An authorization-server error has its own text and no app to connect.
    isEnabled: !isOAuthAuthorizationServerError(searchParams.get("error")),
    search: searchParams.toString(),
  });

  const handleOAuthLogin = async (provider: "github" | "linkedin") => {
    try {
      setBusyAction(provider);

      await setLocalePreferencesCookie();

      // No `redirect`/`oauth_query` param is built here: the current
      // page's query string already carries Better Auth's own signed
      // continuation (forwarded verbatim from /oauth/consent, or set
      // directly by the AS's /oauth2/authorize redirect). The
      // `oauthProviderClient()` plugin on this client automatically reads
      // `window.location.search` and attaches it as `oauth_query`, so once
      // sign-in completes, Better Auth resumes the original authorization
      // transaction instead of following `callbackURL` below — that URL is
      // only a fallback for the (invalid) case of landing here without one.
      // Never use HOME: chrome.identity would then dump the CRM into the popup.
      const { error } = await authClient.signIn.social({
        callbackURL: oauthLoginFallback,
        provider,
      });

      if (error) {
        notifications.show(
          errorNotificationTemplate({
            description: getAuthUserFacingError(error, tCommon),
            title: t("AuthenticationError"),
          }),
        );
      }
    } catch (error) {
      notifications.show(
        errorNotificationTemplate({
          description: getAuthUserFacingError(error, tCommon),
          title: t("UnexpectedError"),
        }),
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handlePasskeyLogin = async () => {
    try {
      setBusyAction("passkey");
      await setLocalePreferencesCookie();

      const { data, error } = await authClient.signIn.passkey();

      if (error) {
        notifyPasskeyLoginError(error, t);
        return;
      }

      const redirectUrl =
        data && typeof data === "object" && "url" in data && typeof data.url === "string"
          ? data.url
          : oauthLoginFallback;
      window.location.assign(redirectUrl);
    } catch (error) {
      notifyPasskeyLoginError(error, t);
    } finally {
      setBusyAction(null);
    }
  };

  const handleEmailSubmit = async (email: string): Promise<boolean> => {
    try {
      setBusyAction("email");
      await setLocalePreferencesCookie();

      const { data, error } = await authClient.signIn.magicLink({
        callbackURL: magicLinkUrls.callbackURL,
        email,
        errorCallbackURL: magicLinkUrls.errorCallbackURL,
      });

      if (error) {
        notifications.show(
          errorNotificationTemplate({
            description: getAuthUserFacingError(error, tCommon),
            title: t("AuthenticationError"),
          }),
        );
        return false;
      }

      return !magicLinkResultNavigates(data);
    } catch (error) {
      notifications.show(
        errorNotificationTemplate({
          description: getAuthUserFacingError(error, tCommon),
          title: t("UnexpectedError"),
        }),
      );
      return false;
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <SocialLoginCard
      authClient={authClient}
      busyAction={busyAction}
      connectApp={connectApp.app}
      connectAppName={connectApp.name}
      continueUrl={magicLinkUrls.callbackURL}
      lastUsedLoginMethod={lastUsedLoginMethod}
      loading={connectApp.isPending}
      oauthProviders={oauthProviders}
      onEmailSubmit={handleEmailSubmit}
      onPasskeyClick={() => detachPromise(handlePasskeyLogin())}
      onProviderClick={handleOAuthLogin}
      surface="oauth"
      websiteUrl={websiteUrl}
    />
  );
}
