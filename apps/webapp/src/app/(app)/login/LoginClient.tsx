"use client";

import { getAuthUserFacingError } from "@bondery/helpers/api";
import { detachPromise } from "@bondery/helpers/async";
import { errorNotificationTemplate } from "@bondery/mantine-next";
import type { OAuthProvidersBitmap } from "@bondery/schemas/oauth-providers";
import { notifications } from "@mantine/notifications";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { type LoginBusyAction, SocialLoginCard } from "@/components/auth/SocialLoginCard";
import { useLock } from "@/components/auth/useLock";
import { usePasskeyLogin } from "@/components/auth/usePasskeyLogin";
import { createWebappAuthClient } from "@/lib/auth/client";
import { setLocalePreferencesCookie } from "@/lib/auth/detectLocale";
import { magicLinkResultNavigates } from "@/lib/auth/magic-link-result";
import { buildLoginMagicLinkUrls } from "@/lib/auth/magic-link-urls";
import { parseReturnIntent, RETURN_INTENT_PARAM } from "@/lib/auth/returnIntent";
import { useCommonTranslations, useLoginPageTranslations } from "@/lib/i18n/generated/hooks";
import { useWebappRuntimeConfig } from "@/lib/platform/runtimeConfig.client";

type LoginClientProps = {
  lastUsedLoginMethod: string | null;
  oauthProviders: OAuthProvidersBitmap | null;
};

export function LoginClient({ lastUsedLoginMethod, oauthProviders }: LoginClientProps) {
  const t = useLoginPageTranslations();
  const tCommon = useCommonTranslations();
  const [busyAction, setBusyAction] = useState<LoginBusyAction>(null);
  const runtimeConfig = useWebappRuntimeConfig();
  const authClient = createWebappAuthClient(runtimeConfig);
  const searchParams = useSearchParams();
  const { websiteUrl } = runtimeConfig;

  const redirectParam = parseReturnIntent(searchParams);
  const origin = typeof window === "undefined" ? runtimeConfig.webappUrl : window.location.origin;
  const magicLinkUrls = buildLoginMagicLinkUrls(origin, redirectParam);
  const postLoginCallbackUrl = (() => {
    const startUrl = new URL("/auth/start", origin);
    if (redirectParam) {
      startUrl.searchParams.set(RETURN_INTENT_PARAM, redirectParam);
    }
    return startUrl.toString();
  })();

  const handleOAuthLogin = async (provider: "github" | "linkedin") => {
    try {
      setBusyAction(provider);
      await setLocalePreferencesCookie();

      // Establish the API's native Better Auth session via social sign-in
      // first, then resume the webapp's OAuth-BFF exchange. Starting at
      // /auth/start without a native session stops on /oauth/login and forces
      // a second provider click. Authorization-server continuations belong on
      // `/oauth/login`, not this page.
      const { error } = await authClient.signIn.social({
        callbackURL: postLoginCallbackUrl,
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

  const lock = useLock(() => setBusyAction(null));
  const logInWithPasskey = usePasskeyLogin({
    authClient,
    lock,
    onStart: setLocalePreferencesCookie,
    resolveTarget: () => postLoginCallbackUrl,
    setBusyAction,
  });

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
      continueUrl={magicLinkUrls.callbackURL}
      getPasskeyTestId="login-passkey"
      getProviderTestId={(providerKey) =>
        providerKey === "github" ? "login-github" : `login-${providerKey}`
      }
      lastUsedLoginMethod={lastUsedLoginMethod}
      lock={lock.picture}
      oauthProviders={oauthProviders}
      onEmailSubmit={handleEmailSubmit}
      onPasskeyClick={() => detachPromise(logInWithPasskey())}
      onProviderClick={handleOAuthLogin}
      surface="webapp"
      websiteUrl={websiteUrl}
    />
  );
}
