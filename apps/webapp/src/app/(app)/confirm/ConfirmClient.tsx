// biome-ignore-all lint/nursery/useReactCompiler: intentional ref sync and controlled local state for React Compiler
"use client";

import { getAuthUserFacingError } from "@bondery/helpers/api";
import { detachPromise } from "@bondery/helpers/async";
import { errorNotificationTemplate } from "@bondery/mantine-next";
import type { UserSettingsResponse } from "@bondery/schemas";
import type { OAuthProviderId, OAuthProvidersBitmap } from "@bondery/schemas/oauth-providers";
import { notifications } from "@mantine/notifications";
import { useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { ConfirmCard } from "@/components/auth/ConfirmCard";
import type { LoginBusyAction } from "@/components/auth/SocialLoginCard";
import { useLock } from "@/components/auth/useLock";
import { usePasskeyLogin } from "@/components/auth/usePasskeyLogin";
import { createWebappAuthClient } from "@/lib/auth/client";
import { stripTransientAuthErrorFromLocation } from "@/lib/auth/magic-link-urls";
import {
  baIdentityMatchesBff,
  buildReconfirmMagicLinkUrls,
  buildReconfirmSettingsUrl,
  getBetterAuthSessionIdentity,
  isBetterAuthSessionFresh,
  type ReconfirmPurpose,
  reconfirmSettingsRoute,
} from "@/lib/auth/reconfirm";
import { useCommonTranslations, useLoginPageTranslations } from "@/lib/i18n/generated/hooks";
import { useWebappRuntimeConfig } from "@/lib/platform/runtimeConfig.client";
import { usePasskeysQuery } from "@/lib/query/hooks/usePasskeys";
import { useSettingsQuery } from "@/lib/query/hooks/useSettings";

type ConfirmClientProps = {
  accountEmail: string;
  hasReturned: boolean;
  lastUsedLoginMethod: string | null;
  oauthProviders: OAuthProvidersBitmap | null;
  purpose: ReconfirmPurpose;
  targetId: string | null;
};

type ConfirmIdentityStatus = "ok" | "mismatch" | "stale";

type ReturnStatus = ConfirmIdentityStatus | "cancelled" | "rejected";

/** What GitHub and LinkedIn send back when the user says no on their page. */
const PROVIDER_CANCEL_CODES = new Set([
  "access_denied",
  "user_cancelled_authorize",
  "user_cancelled_login",
]);

type BffIdentity = {
  email: string;
  userId: string | null;
};

function linkedProviderIds(providers: string[]): Set<"github" | "linkedin"> {
  const linked = new Set<"github" | "linkedin">();
  if (providers.includes("github")) {
    linked.add("github");
  }
  if (providers.includes("linkedin") || providers.includes("linkedin_oidc")) {
    linked.add("linkedin");
  }
  return linked;
}

function shouldOfferSocial(
  purpose: ReconfirmPurpose,
  linked: Set<"github" | "linkedin">,
  provider: "github" | "linkedin",
): boolean {
  if (!linked.has(provider)) {
    return false;
  }
  if (purpose === "link_github" && provider === "github") {
    return false;
  }
  if (purpose === "link_linkedin" && provider === "linkedin") {
    return false;
  }
  return true;
}

function readBffIdentity(
  settings: UserSettingsResponse["data"] | undefined,
  fallbackEmail: string,
): BffIdentity {
  const settingsEmail = settings?.email ?? "";
  const identities = settings?.identities ?? [];
  return {
    // The server-side session always carries the account email. Fall back to it
    // so a failed settings read cannot leave the picker with no email method.
    email: settingsEmail || fallbackEmail,
    userId: identities[0]?.user_id ?? null,
  };
}

async function checkConfirmIdentity(bff: BffIdentity): Promise<ConfirmIdentityStatus> {
  const ba = await getBetterAuthSessionIdentity();
  if (!ba) {
    // No Better Auth session at all — the user must sign in again. This is not
    // a different account, so do not claim an identity mismatch.
    return "stale";
  }
  const match = baIdentityMatchesBff({
    baEmail: ba.email,
    baUserId: ba.id,
    bffEmail: bff.email,
    bffUserId: bff.userId,
  });
  if (!match) {
    return "mismatch";
  }
  if (!(await isBetterAuthSessionFresh())) {
    return "stale";
  }
  return "ok";
}

async function checkReturn(
  queryError: string | null,
  settings: UserSettingsResponse["data"] | undefined,
  accountEmail: string,
): Promise<ReturnStatus> {
  if (queryError) {
    return PROVIDER_CANCEL_CODES.has(queryError) ? "cancelled" : "rejected";
  }
  if (!settings) {
    return "stale";
  }
  return await checkConfirmIdentity(readBffIdentity(settings, accountEmail));
}

export function ConfirmClient({
  accountEmail,
  hasReturned,
  lastUsedLoginMethod,
  oauthProviders,
  purpose,
  targetId,
}: ConfirmClientProps) {
  const t = useLoginPageTranslations();
  const tCommon = useCommonTranslations();
  const [busyAction, setBusyAction] = useState<LoginBusyAction>(null);
  const [methodPickerOpen, setMethodPickerOpen] = useState(!hasReturned);
  const returnHandledRef = useRef(false);
  const runtimeConfig = useWebappRuntimeConfig();
  const authClient = createWebappAuthClient(runtimeConfig);
  const searchParams = useSearchParams();
  const { websiteUrl } = runtimeConfig;
  const { data: settingsResult, isPending: settingsPending } = useSettingsQuery();
  const { data: passkeys = [], isPending: passkeysPending } = usePasskeysQuery();

  const origin = typeof window === "undefined" ? runtimeConfig.webappUrl : window.location.origin;
  const magicLinkUrls = buildReconfirmMagicLinkUrls(origin, purpose, targetId);
  const settingsUrl = buildReconfirmSettingsUrl(origin, purpose, targetId);
  const bff = readBffIdentity(settingsResult?.data, accountEmail);
  const providers = settingsResult?.data?.providers ?? [];
  const linked = linkedProviderIds(providers);
  const allowedOAuthProviders: OAuthProviderId[] = [];
  if (shouldOfferSocial(purpose, linked, "github")) {
    allowedOAuthProviders.push("github");
  }
  if (shouldOfferSocial(purpose, linked, "linkedin")) {
    allowedOAuthProviders.push("linkedin");
  }

  const lock = useLock(() => {
    setBusyAction(null);
    setMethodPickerOpen(true);
  });

  const showIdentityError = (status: ConfirmIdentityStatus) => {
    notifications.show(
      errorNotificationTemplate({
        description: status === "mismatch" ? t("ConfirmMismatch") : t("ConfirmStillStale"),
        id: `confirm-identity-${status}`,
        title: t("ConfirmTitle"),
      }),
    );
  };

  /** The user is back from GitHub, LinkedIn or the email link. The lock shows the answer. */
  const finishReturn = useEffectEvent(async () => {
    const queryError = searchParams.get("error");
    const status = await checkReturn(queryError, settingsResult?.data, accountEmail);
    if (status === "ok") {
      await lock.open();
      window.location.assign(settingsUrl);
      return;
    }

    setMethodPickerOpen(true);
    if (queryError) {
      stripTransientAuthErrorFromLocation();
    }
    // A user who said no on the page of GitHub or LinkedIn knows why they are back.
    if (status === "cancelled") {
      return;
    }

    if (status === "rejected") {
      // Without a message, a rejected link looks like a dead button.
      notifications.show(
        errorNotificationTemplate({
          description: getAuthUserFacingError({ code: queryError }, tCommon),
          id: `confirm-return-error-${queryError}`,
          title: t("AuthenticationError"),
        }),
      );
    } else {
      showIdentityError(status);
    }
    await lock.deny();
  });

  useEffect(() => {
    if (!hasReturned || returnHandledRef.current || settingsPending) {
      return;
    }
    returnHandledRef.current = true;
    detachPromise(finishReturn());
  }, [hasReturned, settingsPending]);

  const handleOAuthLogin = async (provider: "github" | "linkedin") => {
    try {
      setBusyAction(provider);
      const { error } = await authClient.signIn.social({
        callbackURL: magicLinkUrls.callbackURL,
        errorCallbackURL: magicLinkUrls.errorCallbackURL,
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

  const logInWithPasskey = usePasskeyLogin({
    authClient,
    lock,
    resolveTarget: async () => {
      const status = await checkConfirmIdentity(bff);
      if (status === "ok") {
        return settingsUrl;
      }
      showIdentityError(status);
      return null;
    },
    setBusyAction,
  });

  const handleEmailSubmit = async (email: string): Promise<boolean> => {
    try {
      setBusyAction("email");
      const { error } = await authClient.signIn.magicLink({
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

      return true;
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

  const showMethods = methodPickerOpen && !settingsPending && !passkeysPending;

  return (
    <ConfirmCard
      accountAvatarUrl={settingsResult?.data?.avatarUrl ?? null}
      accountEmail={bff.email}
      accountName={settingsResult?.data?.name ?? null}
      allowedOAuthProviders={allowedOAuthProviders}
      busyAction={busyAction}
      cancelHref={reconfirmSettingsRoute(purpose)}
      hasPasskey={passkeys.length > 0}
      lastUsedLoginMethod={lastUsedLoginMethod}
      loading={!showMethods}
      lock={lock.picture}
      oauthProviders={oauthProviders}
      onEmailSubmit={handleEmailSubmit}
      onPasskeyClick={() => detachPromise(logInWithPasskey())}
      onProviderClick={handleOAuthLogin}
      purpose={purpose}
      websiteUrl={websiteUrl}
    />
  );
}
