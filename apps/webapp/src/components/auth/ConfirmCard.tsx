"use client";

import { detachPromise } from "@bondery/helpers/async";
import { isEmailSignInEnabled } from "@bondery/helpers/auth/oauth-providers";
import { ButtonStack, StackButton } from "@bondery/mantine-next";
import type { OAuthProviderId, OAuthProvidersBitmap } from "@bondery/schemas/oauth-providers";
import { Stack } from "@mantine/core";
import { useState } from "react";
import type { ReconfirmPurpose } from "@/lib/auth/reconfirm";
import { useCommonTranslations, useLoginPageTranslations } from "@/lib/i18n/generated/hooks";
import { TypedTrans } from "@/lib/i18n/TypedTrans";
import { AccountCard } from "./AccountCard";
import { BOLD_EMAIL_TAG } from "./boldEmailTag";
import { LoginBrandShell } from "./LoginBrandShell";
import { type LoginBusyAction, LoginProviderButtons } from "./LoginProviderButtons";
import { CheckEmailStep } from "./steps/CheckEmailStep";
import { ConfirmMethodsStep } from "./steps/ConfirmMethodsStep";
import type { LockPicture } from "./useLock";
import { usePasskeySupport } from "./usePasskeySupport";
import { useResendCountdown } from "./useResendCountdown";
import { useStepFocus } from "./useStepFocus";

type ConfirmCardProps = {
  accountAvatarUrl: string | null;
  accountEmail: string;
  accountName: string | null;
  allowedOAuthProviders: OAuthProviderId[];
  busyAction: LoginBusyAction;
  cancelHref: string;
  hasPasskey: boolean;
  lastUsedLoginMethod: string | null;
  loading: boolean;
  /** Moves during a passkey login, and when the user comes back from another method. */
  lock: LockPicture;
  oauthProviders: OAuthProvidersBitmap | null;
  onEmailSubmit: (email: string) => Promise<boolean>;
  onPasskeyClick: () => void;
  onProviderClick: (provider: OAuthProviderId) => void;
  purpose: ReconfirmPurpose;
  websiteUrl: string;
};

/**
 * Step-up confirm: only the methods of this account, and no session poll, because a
 * session already exists.
 */
export function ConfirmCard({
  accountAvatarUrl,
  accountEmail,
  accountName,
  allowedOAuthProviders,
  busyAction,
  cancelHref,
  hasPasskey,
  lastUsedLoginMethod,
  loading,
  lock,
  oauthProviders,
  onEmailSubmit,
  onPasskeyClick,
  onProviderClick,
  purpose,
  websiteUrl,
}: ConfirmCardProps) {
  const t = useLoginPageTranslations();
  const tCommon = useCommonTranslations();
  const passkeySupported = usePasskeySupport();
  const [isSent, setIsSent] = useState(false);
  const resend = useResendCountdown();
  const { headingRef, requestFocus } = useStepFocus();
  const isBusy = busyAction !== null;
  const email = accountEmail.trim();

  const sendLink = async () => {
    if (!(await onEmailSubmit(email))) {
      return;
    }

    resend.start();
    if (!isSent) {
      requestFocus();
      setIsSent(true);
    }
  };

  const cancel = (
    <StackButton
      component="a"
      data-testid="confirm-cancel"
      disabled={isBusy}
      href={cancelHref}
      variant="subtle"
    >
      {tCommon("actions.cancel")}
    </StackButton>
  );

  return (
    <LoginBrandShell
      art={isSent ? "mail-open" : "shield"}
      backHref={cancelHref}
      loading={loading}
      lock={isSent ? null : lock}
      websiteUrl={websiteUrl}
    >
      {isSent ? (
        <CheckEmailStep
          description={
            <TypedTrans
              components={BOLD_EMAIL_TAG}
              i18nKey="ConfirmCheckYourEmailText"
              t={t}
              values={{ email }}
            />
          }
          headingRef={headingRef}
          isBusy={isBusy}
          isSending={busyAction === "email"}
          onResend={() => detachPromise(sendLink())}
          resendSeconds={resend.seconds}
        >
          {cancel}
        </CheckEmailStep>
      ) : (
        <ConfirmMethodsStep
          accountCard={
            <AccountCard avatarUrl={accountAvatarUrl} email={email} name={accountName} />
          }
          headingRef={headingRef}
          purpose={purpose}
        >
          <Stack gap="xs">
            <LoginProviderButtons
              allowedOAuthProviders={allowedOAuthProviders}
              busyAction={busyAction}
              email={
                email
                  ? {
                      isEnabled: isEmailSignInEnabled(oauthProviders),
                      label: t("EmailMeALink"),
                      onClick: () => detachPromise(sendLink()),
                      testId: "login-email-send",
                    }
                  : undefined
              }
              getPasskeyTestId="confirm-passkey"
              getProviderTestId={(providerKey) => `confirm-${providerKey}`}
              lastUsedLoginMethod={lastUsedLoginMethod}
              oauthProviders={oauthProviders}
              onPasskeyClick={onPasskeyClick}
              onProviderClick={onProviderClick}
              showPasskey={hasPasskey && passkeySupported}
            />
            <ButtonStack>{cancel}</ButtonStack>
          </Stack>
        </ConfirmMethodsStep>
      )}
    </LoginBrandShell>
  );
}
