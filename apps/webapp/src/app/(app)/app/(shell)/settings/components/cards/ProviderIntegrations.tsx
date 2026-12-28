"use client";

import type { OAuthProvidersBitmap } from "@bondery/schemas/oauth-providers";
import { Stack, Text } from "@mantine/core";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { ConnectedAccountTiles } from "./ConnectedAccountTiles";
import type { UserIdentity } from "./socialSignInActions";

interface ProviderIntegrationsProps {
  oauthProviders: OAuthProvidersBitmap | null;
  providers: string[];
  userIdentities: UserIdentity[];
}

/** The sign-in providers. A tile turns success green once its account is linked. */
export function ProviderIntegrations({
  providers,
  userIdentities,
  oauthProviders,
}: ProviderIntegrationsProps) {
  const t = useSettingsPageTranslations("Profile");

  return (
    <Stack gap="md">
      <div>
        <Text fw={500} mb={4} size="sm">
          {t("ConnectedAccounts")}
        </Text>
        <Text c="dimmed" size="xs">
          {t("ConnectedAccountsDescription")}
        </Text>
      </div>
      <ConnectedAccountTiles
        oauthProviders={oauthProviders}
        providers={providers}
        userIdentities={userIdentities}
      />
    </Stack>
  );
}
