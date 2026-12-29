"use client";

import { WEBAPP_ROUTES } from "@bondery/helpers/globals/paths";
import { PersonChip } from "@bondery/mantine-next";
import { Stack, TextInput } from "@mantine/core";
import { IconChevronRight, IconMail } from "@tabler/icons-react";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { useMePersonQuery } from "@/lib/query/hooks/useMePerson";
import { useOAuthProvidersQuery } from "@/lib/query/hooks/useOAuthProviders";
import { useSettingsQuery } from "@/lib/query/hooks/useSettings";
import { ConnectedAccountTiles } from "../cards/ConnectedAccountTiles";
import { DeleteAccountRow } from "../cards/DeleteAccountRow";
import { LogoutRow } from "../cards/LogoutRow";
import { PasskeysBlock } from "../cards/PasskeysBlock";
import { SettingsGroup } from "../layout/SettingsGroup";
import { SettingsRow } from "../layout/SettingsRow";

/** Who you are, how you sign in, and how you leave. */
export function ProfileSection() {
  const t = useSettingsPageTranslations("Profile");
  const tData = useSettingsPageTranslations("DataManagement");
  const { data: settingsResult } = useSettingsQuery();
  const { data: myselfPerson = null } = useMePersonQuery("small");
  const { data: oauthProviders = null } = useOAuthProvidersQuery();

  const settings = settingsResult?.data;
  if (!settings) {
    return null;
  }

  return (
    <Stack gap="xl">
      <SettingsGroup>
        <SettingsRow
          description={t("YourProfileCardDescription")}
          kind="switch"
          title={t("YourProfileCard")}
        >
          <PersonChip
            href={WEBAPP_ROUTES.MYSELF}
            isClickable
            person={myselfPerson}
            rightSection={<IconChevronRight size={14} />}
            size="md"
          />
        </SettingsRow>
        <SettingsRow
          helpAriaLabel={t("EmailInfoAriaLabel")}
          helpLabel={t("EmailDisabledTooltip")}
          kind="field"
          title={t("Email")}
        >
          <TextInput
            aria-label={t("Email")}
            disabled
            leftSection={<IconMail size={16} />}
            placeholder={t("EmailPlaceholder")}
            type="email"
            value={settings.email ?? ""}
          />
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup
        description={t("ConnectedAccountsDescription")}
        isPlain
        title={t("ConnectedAccounts")}
      >
        <ConnectedAccountTiles
          oauthProviders={oauthProviders}
          providers={settings.providers ?? []}
          userIdentities={settings.identities ?? []}
        />
      </SettingsGroup>

      <PasskeysBlock />

      <SettingsGroup title={tData("AccountTitle")}>
        <LogoutRow />
        <DeleteAccountRow />
      </SettingsGroup>
    </Stack>
  );
}
