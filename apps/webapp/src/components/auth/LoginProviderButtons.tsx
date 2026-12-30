"use client";

import {
  areAllOAuthProvidersDisabled,
  isOAuthProviderEnabled,
} from "@bondery/helpers/auth/oauth-providers";
import { ButtonStack, StackButton, type StackButtonProps } from "@bondery/mantine-next";
import type { OAuthProviderId, OAuthProvidersBitmap } from "@bondery/schemas/oauth-providers";
import { Text, Tooltip } from "@mantine/core";
import {
  IconBrandGithubFilled,
  IconBrandLinkedinFilled,
  IconFingerprint,
  IconMail,
} from "@tabler/icons-react";
import type { ReactElement } from "react";
import { type LoginMethod, resolveFilledLoginMethod } from "@/lib/auth/last-login-method";
import { useLoginPageTranslations } from "@/lib/i18n/generated/hooks";
import { INTEGRATION_PROVIDERS } from "@/lib/platform/config";

type IntegrationProvider = (typeof INTEGRATION_PROVIDERS)[number];

type LoginBusyAction = OAuthProviderId | "email" | "passkey" | null;

type LoginProviderButtonsProps = {
  allowedOAuthProviders?: OAuthProviderId[];
  busyAction: LoginBusyAction;
  /** Omit to hide the email method. */
  email?: {
    isEnabled: boolean;
    label: string;
    onClick: () => void;
    testId: string;
  };
  getPasskeyTestId?: string;
  getProviderTestId?: (providerKey: string) => string | undefined;
  lastUsedLoginMethod: string | null;
  oauthProviders: OAuthProvidersBitmap | null;
  onPasskeyClick: () => void;
  onProviderClick: (provider: OAuthProviderId) => void;
  showPasskey: boolean;
};

const PROVIDER_ICONS = {
  github: IconBrandGithubFilled,
  linkedin: IconBrandLinkedinFilled,
};

/** GitHub black does not show on a dark sheet, so the filled button turns white there. */
const GITHUB_DARK_STYLE = {
  "--button-bg": "light-dark(black, var(--mantine-color-white))",
  "--button-color": "light-dark(var(--mantine-color-white), black)",
  "--button-hover": "light-dark(var(--mantine-color-dark-6), var(--mantine-color-gray-2))",
};

function listProviders(allowed?: OAuthProviderId[]): readonly IntegrationProvider[] {
  return allowed === undefined
    ? INTEGRATION_PROVIDERS
    : INTEGRATION_PROVIDERS.filter((provider) => allowed.includes(provider.provider));
}

/** A method that the server has not set up explains itself in a tooltip. */
function withUnavailableTooltip(button: ReactElement, key: string, label: string | null) {
  if (label === null) {
    return button;
  }

  return (
    <Tooltip key={key} label={label}>
      <span style={{ display: "block", width: "100%" }}>{button}</span>
    </Tooltip>
  );
}

type ProviderButtonProps = Omit<StackButtonProps, "children"> & {
  isEnabled: boolean;
  provider: IntegrationProvider;
};

function ProviderButton({ disabled, isEnabled, provider, variant, ...props }: ProviderButtonProps) {
  const t = useLoginPageTranslations();
  const Icon = PROVIDER_ICONS[provider.provider];
  const isFilled = variant === "filled";

  return (
    <StackButton
      {...props}
      disabled={!isEnabled || disabled}
      icon={
        // On a neutral button the LinkedIn mark keeps its brand blue.
        <Icon
          color={!isFilled && provider.provider === "linkedin" ? provider.iconColor : undefined}
          size={20}
        />
      }
      loadingLabel={t("LoadingContinueWith", { provider: provider.displayName })}
      style={isFilled && provider.provider === "github" ? GITHUB_DARK_STYLE : undefined}
      variant={variant}
    >
      {t("ContinueWith", { provider: provider.displayName })}
    </StackButton>
  );
}

/** The sign-in methods. The order never changes: LinkedIn, GitHub, passkey, email. */
function LoginProviderButtons({
  allowedOAuthProviders,
  busyAction,
  email,
  getPasskeyTestId,
  getProviderTestId,
  lastUsedLoginMethod,
  oauthProviders,
  onPasskeyClick,
  onProviderClick,
  showPasskey,
}: LoginProviderButtonsProps) {
  const t = useLoginPageTranslations();
  const providers = listProviders(allowedOAuthProviders);
  const allOAuthDisabled =
    allowedOAuthProviders === undefined && areAllOAuthProvidersDisabled(oauthProviders);

  const offeredMethods: LoginMethod[] = providers
    .filter((provider) => isOAuthProviderEnabled(oauthProviders, provider.provider))
    .map((provider) => provider.provider);
  if (showPasskey) {
    offeredMethods.push("passkey");
  }
  if (email?.isEnabled) {
    offeredMethods.push("email");
  }
  const filledMethod = resolveFilledLoginMethod(lastUsedLoginMethod, offeredMethods);

  const methodProps = (method: LoginMethod, filledColor: string) => {
    const isFilled = filledMethod === null || filledMethod === method;
    const isLoading = busyAction === method;

    return {
      badge: filledMethod === method ? t("LastUsed") : undefined,
      badgeTestId: "login-last-used-badge",
      color: isFilled ? filledColor : undefined,
      disabled: busyAction !== null && !isLoading,
      isLoading,
      variant: isFilled ? "filled" : "default",
    };
  };

  return (
    <ButtonStack>
      {allOAuthDisabled ? (
        <Text c="dimmed" size="sm">
          {t("ProvidersUnavailable")}
        </Text>
      ) : null}

      {providers.map((provider) => {
        const providerId = provider.provider;
        const enabled = isOAuthProviderEnabled(oauthProviders, providerId);

        return withUnavailableTooltip(
          <ProviderButton
            {...methodProps(providerId, provider.backgroundColor)}
            data-testid={getProviderTestId?.(provider.providerKey)}
            isEnabled={enabled}
            key={providerId}
            onClick={() => onProviderClick(providerId)}
            provider={provider}
          />,
          providerId,
          enabled ? null : t("ProviderUnavailable", { provider: provider.displayName }),
        );
      })}

      {showPasskey ? (
        <StackButton
          {...methodProps("passkey", "gray.7")}
          data-testid={getPasskeyTestId}
          icon={<IconFingerprint size={20} />}
          loadingLabel={t("LoadingContinueWithPasskey")}
          onClick={onPasskeyClick}
        >
          {t("ContinueWithPasskey")}
        </StackButton>
      ) : null}

      {email
        ? withUnavailableTooltip(
            <StackButton
              {...methodProps("email", "branding-primary")}
              data-testid={email.testId}
              disabled={!email.isEnabled || methodProps("email", "").disabled}
              icon={<IconMail size={20} />}
              key="email"
              loadingLabel={t("LoadingSendLoginLink")}
              onClick={email.onClick}
            >
              {email.label}
            </StackButton>,
            "email",
            email.isEnabled ? null : t("EmailSignInUnavailable"),
          )
        : null}
    </ButtonStack>
  );
}

export { type LoginBusyAction, LoginProviderButtons };
