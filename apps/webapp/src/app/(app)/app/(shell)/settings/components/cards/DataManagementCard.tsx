"use client";

import { TileCardGrid } from "@bondery/mantine-next";
import { CardSection, Divider, Stack, Text } from "@mantine/core";
import { IconDatabase } from "@tabler/icons-react";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import {
  SETTINGS_DATA_MANAGEMENT_SECTION_ID,
  SETTINGS_DELETE_ACCOUNT_SECTION_ID,
  SETTINGS_EXPORT_SECTION_ID,
  SETTINGS_IMPORT_SECTION_ID,
  SETTINGS_LOGOUT_SECTION_ID,
  SETTINGS_PRODUCT_ANALYTICS_SECTION_ID,
  SETTINGS_SYNC_SECTION_ID,
} from "../../settingsSectionIds";
import { BonderyExportSection } from "./BonderyExportSection";
import { BonderyImportSection } from "./BonderyImportSection";
import { DeleteAccountSection } from "./DeleteAccountSection";
import { ImportSourceTile } from "./ImportSourceTile";
import { InstagramImportSection } from "./InstagramImportSection";
import { LinkedInImportSection } from "./LinkedInImportSection";
import { LogoutSection } from "./LogoutSection";
import { ProductAnalyticsSection } from "./ProductAnalyticsSection";
import { SettingsSection } from "./SettingsSection";
import { SyncSection } from "./SyncSection";
import { ThunderbirdImportSection } from "./ThunderbirdImportSection";

const SECTION_SCROLL_MARGIN = { scrollMarginTop: "var(--mantine-spacing-md)" };

export function DataManagementCard() {
  const t = useSettingsPageTranslations("DataManagement");

  return (
    <SettingsSection
      icon={<IconDatabase size={20} stroke={1.5} />}
      id={SETTINGS_DATA_MANAGEMENT_SECTION_ID}
      title={t("Title")}
    >
      <CardSection
        id={SETTINGS_SYNC_SECTION_ID}
        inheritPadding
        py="md"
        style={SECTION_SCROLL_MARGIN}
      >
        <SyncSection />
      </CardSection>

      <Divider />

      <CardSection
        id={SETTINGS_IMPORT_SECTION_ID}
        inheritPadding
        py="md"
        style={SECTION_SCROLL_MARGIN}
      >
        <Stack gap="sm">
          <div>
            <Text fw={500} size="sm">
              {t("ImportSectionTitle")}
            </Text>
            <Text c="dimmed" size="xs">
              {t("ImportContactsDescription")}
            </Text>
          </div>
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
        </Stack>
      </CardSection>

      <Divider />

      <CardSection
        id={SETTINGS_EXPORT_SECTION_ID}
        inheritPadding
        py="md"
        style={SECTION_SCROLL_MARGIN}
      >
        <Stack gap="sm">
          <div>
            <Text fw={500} size="sm">
              {t("Export.SectionTitle")}
            </Text>
            <Text c="dimmed" size="xs">
              {t("Export.Description")}
            </Text>
          </div>
          <TileCardGrid>
            <BonderyExportSection />
          </TileCardGrid>
        </Stack>
      </CardSection>

      <Divider />

      <CardSection
        id={SETTINGS_PRODUCT_ANALYTICS_SECTION_ID}
        inheritPadding
        py="md"
        style={SECTION_SCROLL_MARGIN}
      >
        <ProductAnalyticsSection />
      </CardSection>

      <Divider />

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
