"use client";

import { TileCardGrid } from "@bondery/mantine-next";
import { CardSection } from "@mantine/core";
import { IconApps } from "@tabler/icons-react";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { SETTINGS_APPS_SECTION_ID } from "../../settingsSectionIds";
import { DesktopAppTile } from "./appTiles";
import { SettingsSection } from "./SettingsSection";

export function AppsCard() {
  const t = useSettingsPageTranslations("Apps");

  return (
    <SettingsSection
      icon={<IconApps size={20} stroke={1.5} />}
      id={SETTINGS_APPS_SECTION_ID}
      title={t("Title")}
    >
      <CardSection inheritPadding py="md">
        <TileCardGrid minCardWidth="17rem">
          <DesktopAppTile />
        </TileCardGrid>
      </CardSection>
    </SettingsSection>
  );
}
