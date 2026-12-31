"use client";

import { detachPromise } from "@bondery/helpers/async";
import { isEmailSignInEnabled } from "@bondery/helpers/auth/oauth-providers";
import type { OAuthProviderId, OAuthProvidersBitmap } from "@bondery/schemas/oauth-providers";
import { Stack } from "@mantine/core";
import { useSearchParams } from "next/navigation";
import { isOAuthAuthorizationServerError } from "@/lib/auth/authorization-server-error";
import type { WebappAuthClient } from "@/lib/auth/client";
import type { ConnectApp } from "@/lib/auth/oauth-client-app";
import { useLoginPageTranslations } from "@/lib/i18n/generated/hooks";
import type { LockState } from "./LockArt";
import { LoginBrandShell } from "./LoginBrandShell";
import { LoginHeading } from "./LoginHeading";
import { type LoginBusyAction, LoginProviderButtons } from "./LoginProviderButtons";
import { LoginTerms } from "./LoginTerms";
import { EmailStep } from "./steps/EmailStep";
import { LinkExpiredStep } from "./steps/LinkExpiredStep";
import { LoginLinkSentStep } from "./steps/LoginLinkSentStep";
import { LoginMethodsStep } from "./steps/LoginMethodsStep";
import { useLoginQueryError } from "./useLoginQueryError";
import { useLoginSteps } from "./useLoginSteps";
import { usePasskeySupport } from "./usePasskeySupport";
import { useSessionPoll } from "./useSessionPoll";

type SocialLoginCardProps = {
  authClient: WebappAuthClient;
  busyAction: LoginBusyAction;
  /** The app that waits for this sign-in, if we know its logo. */
  connectApp?: ConnectApp;
  /** Name of the app that waits for this sign-in. */
  connectAppName?: string | null;
  continueUrl: string;
  getPasskeyTestId?: string;
  getProviderTestId?: (providerKey: string) => string | undefined;
  lastUsedLoginMethod: string | null;
  /** The name of the waiting app is not known yet. */
  loading?: boolean;
  /** What the lock shows during a passkey login. */
  lock: LockState | null;
  oauthProviders: OAuthProvidersBitmap | null;
  onEmailSubmit: (email: string) => Promise<boolean>;
  onPasskeyClick: () => void;
  onProviderClick: (provider: OAuthProviderId) => void;
  surface: LoginSurface;
  websiteUrl: string;
};

export type { LoginBusyAction } from "./LoginProviderButtons";

export type LoginSurface = "oauth" | "webapp";

export function SocialLoginCard({
  authClient,
  busyAction,
  connectApp,
  connectAppName,
  continueUrl,
  getPasskeyTestId,
  getProviderTestId,
  lastUsedLoginMethod,
  loading = false,
  lock,
  oauthProviders,
  onEmailSubmit,
  onPasskeyClick,
  onProviderClick,
  surface,
  websiteUrl,
}: SocialLoginCardProps) {
  const t = useLoginPageTranslations();
  const queryError = useSearchParams().get("error");
  const passkeySupported = usePasskeySupport();
  const steps = useLoginSteps({ onEmailSubmit, queryError });
  const { goToStep, headingRef, sentEmail, step } = steps;
  const isBusy = busyAction !== null;
  const isSending = busyAction === "email";

  useLoginQueryError(queryError);
  useSessionPoll({ authClient, continueUrl, isActive: sentEmail !== null });

  if (loading) {
    return (
      <LoginBrandShell connect={{ app: connectApp, state: "idle" }} loading websiteUrl={websiteUrl}>
        {null}
      </LoginBrandShell>
    );
  }

  if (isOAuthAuthorizationServerError(queryError)) {
    return (
      <LoginBrandShell connect={{ state: "failed" }} websiteUrl={websiteUrl}>
        <LoginHeading title={t("AuthorizationWindowInvalidTitle")}>
          {t("AuthorizationWindowInvalidBody")}
        </LoginHeading>
      </LoginBrandShell>
    );
  }

  if (step === "email") {
    const backToMethods = () => goToStep("methods");

    return (
      <LoginBrandShell
        art="mail"
        isCompact
        onBack={isBusy ? () => undefined : backToMethods}
        websiteUrl={websiteUrl}
      >
        <EmailStep
          initialEmail={sentEmail ?? ""}
          isBusy={isBusy}
          isSending={isSending}
          onBack={backToMethods}
          onSubmit={steps.submitEmail}
        />
      </LoginBrandShell>
    );
  }

  if (step === "sent" && sentEmail !== null) {
    const backToEmail = () => goToStep("email");

    return (
      <LoginBrandShell art="mail-open" onBack={backToEmail} websiteUrl={websiteUrl}>
        <LoginLinkSentStep
          connectAppName={connectAppName}
          email={sentEmail}
          headingRef={headingRef}
          isBusy={isBusy}
          isSameDeviceOnly={surface === "oauth"}
          isSending={isSending}
          onResend={() => detachPromise(steps.sendLink(sentEmail))}
          onUseAnotherEmail={backToEmail}
          resendSeconds={steps.resendSeconds}
        />
      </LoginBrandShell>
    );
  }

  if (step === "expired") {
    return (
      <LoginBrandShell art="mail-expired" websiteUrl={websiteUrl}>
        <LinkExpiredStep
          headingRef={headingRef}
          onLogInAnotherWay={() => goToStep("methods")}
          onRequestNewLink={() => goToStep("email")}
        />
      </LoginBrandShell>
    );
  }

  return (
    <LoginBrandShell
      connect={connectAppName ? { app: connectApp, state: "idle" } : undefined}
      lock={lock}
      websiteUrl={websiteUrl}
    >
      <Stack gap="lg">
        <LoginMethodsStep
          description={connectAppName ? t("ConnectDescription") : t("Description")}
          headingRef={headingRef}
          title={connectAppName ? t("ConnectTitle", { app: connectAppName }) : t("FormTitle")}
        >
          <LoginProviderButtons
            busyAction={busyAction}
            email={{
              isEnabled: isEmailSignInEnabled(oauthProviders),
              label: t("ContinueWithEmail"),
              onClick: () => goToStep("email"),
              testId: "login-email-submit",
            }}
            getPasskeyTestId={getPasskeyTestId}
            getProviderTestId={getProviderTestId}
            lastUsedLoginMethod={lastUsedLoginMethod}
            oauthProviders={oauthProviders}
            onPasskeyClick={onPasskeyClick}
            onProviderClick={onProviderClick}
            showPasskey={passkeySupported}
          />
        </LoginMethodsStep>
        <LoginTerms websiteUrl={websiteUrl} />
      </Stack>
    </LoginBrandShell>
  );
}
