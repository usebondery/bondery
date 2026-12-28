"use client";

import { CardSection, Divider } from "@mantine/core";
import { IconUserCog } from "@tabler/icons-react";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import {
  SETTINGS_ACCOUNT_SECTION_ID,
  SETTINGS_DELETE_ACCOUNT_SECTION_ID,
  SETTINGS_LOGOUT_SECTION_ID,
} from "../../settingsSectionIds";
import { DeleteAccountSection } from "./DeleteAccountSection";
import { LogoutSection } from "./LogoutSection";
import { SettingsSection } from "./SettingsSection";

const SECTION_SCROLL_MARGIN = { scrollMarginTop: "var(--mantine-spacing-md)" };

/** Sign out and account deletion. */
export function AccountCard() {
  const t = useSettingsPageTranslations("DataManagement");

  return (
    <SettingsSection
      icon={<IconUserCog size={20} stroke={1.5} />}
      id={SETTINGS_ACCOUNT_SECTION_ID}
      title={t("AccountTitle")}
    >
      <CardSection
        id={SETTINGS_LOGOUT_SECTION_ID}
        inheritPadding
        py="md"
        style={SECTION_SCROLL_MARGIN}
      >
        <LogoutSection />
      </CardSection>

      <Divider />

      <CardSection
        id={SETTINGS_DELETE_ACCOUNT_SECTION_ID}
        inheritPadding
        py="md"
        style={SECTION_SCROLL_MARGIN}
      >
        <DeleteAccountSection />
      </CardSection>
    </SettingsSection>
  );
}
