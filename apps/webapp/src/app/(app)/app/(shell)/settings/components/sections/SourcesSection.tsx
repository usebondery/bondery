"use client";

import { TileCardGrid } from "@bondery/mantine-next";
import { Stack } from "@mantine/core";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { SETTINGS_IMPORT_ID } from "@/lib/navigation/settingsSections";
import { BonderyImportSection } from "../cards/BonderyImportSection";
import { BrowserExtensionTile } from "../cards/BrowserExtensionTile";
import { ImportSourceTile } from "../cards/ImportSourceTile";
import { InstagramImportSection } from "../cards/InstagramImportSection";
import { LinkedInImportSection } from "../cards/LinkedInImportSection";
import { ThunderbirdImportSection } from "../cards/ThunderbirdImportSection";
import { SettingsGroup } from "../layout/SettingsGroup";

const APP_TILE_MIN_WIDTH = "17rem";

/** Data that comes into Bondery. */
export function SourcesSection() {
  const t = useSettingsPageTranslations("DataManagement");

  return (
    <Stack gap="xl">
      <SettingsGroup
        description={t("Sources.ContinuousDescription")}
        isPlain
        title={t("Sources.ContinuousTitle")}
      >
        <TileCardGrid minCardWidth={APP_TILE_MIN_WIDTH}>
          <BrowserExtensionTile />
        </TileCardGrid>
      </SettingsGroup>

      <SettingsGroup
        description={t("ImportContactsDescription")}
        id={SETTINGS_IMPORT_ID}
        isPlain
        title={t("ImportSectionTitle")}
      >
        <TileCardGrid>
          <LinkedInImportSection />
          <InstagramImportSection />
          <ImportSourceTile sourceId="proton" />
          <ImportSourceTile sourceId="google" />
          <ImportSourceTile sourceId="outlook" />
          <ImportSourceTile sourceId="seznam" />
          <ImportSourceTile sourceId="samsung" />
          <ImportSourceTile sourceId="nextcloud" />
          <ImportSourceTile sourceId="apple" />
          <ThunderbirdImportSection />
          <ImportSourceTile sourceId="other" />
          <BonderyImportSection />
        </TileCardGrid>
      </SettingsGroup>
    </Stack>
  );
}
