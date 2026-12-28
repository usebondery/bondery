"use client";

import { TileCardGrid } from "@bondery/mantine-next";
import { CardSection, Divider } from "@mantine/core";
import {
  IconArrowsLeftRight,
  IconDatabase,
  IconDatabaseExport,
  IconDatabaseImport,
} from "@tabler/icons-react";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { useMcpHashOpen } from "../../hooks/useMcpHashOpen";
import {
  SETTINGS_CONNECTIONS_SECTION_ID,
  SETTINGS_DATA_MANAGEMENT_SECTION_ID,
  SETTINGS_DESTINATIONS_SECTION_ID,
  SETTINGS_EXPORT_SECTION_ID,
  SETTINGS_IMPORT_SECTION_ID,
  SETTINGS_PRODUCT_ANALYTICS_SECTION_ID,
  SETTINGS_SOURCES_SECTION_ID,
} from "../../settingsSectionIds";
import { ApiKeysBlock } from "./ApiKeysBlock";
import { BrowserExtensionTile, CardDavTile, McpTile } from "./appTiles";
import { BonderyExportSection } from "./BonderyExportSection";
import { BonderyImportSection } from "./BonderyImportSection";
import { DataManagementBlock, DataManagementGroup } from "./DataManagementGroup";
import { ImportSourceTile } from "./ImportSourceTile";
import { InstagramImportSection } from "./InstagramImportSection";
import { LinkedInImportSection } from "./LinkedInImportSection";
import { ProductAnalyticsSection } from "./ProductAnalyticsSection";
import { SettingsSection } from "./SettingsSection";
import { ThunderbirdImportSection } from "./ThunderbirdImportSection";

const APP_TILE_MIN_WIDTH = "17rem";
const SCROLL_MARGIN = { scrollMarginTop: "var(--mantine-spacing-md)" };

interface DataManagementCardProps {
  apiBaseUrl: string;
  /**
   * True when this page load is a revoke step-up return.
   * ReconfirmResume removes `action` before this card can read it.
   */
  suppressMcpHashOpen: boolean;
}

/** Every way data moves, by direction: sources, destinations and two-way connections. */
export function DataManagementCard({ apiBaseUrl, suppressMcpHashOpen }: DataManagementCardProps) {
  const t = useSettingsPageTranslations("DataManagement");
  useMcpHashOpen({ apiBaseUrl, suppressMcpHashOpen });

  return (
    <SettingsSection
      icon={<IconDatabase size={20} stroke={1.5} />}
      id={SETTINGS_DATA_MANAGEMENT_SECTION_ID}
      title={t("Title")}
    >
      <CardSection id={SETTINGS_SOURCES_SECTION_ID} inheritPadding py="lg" style={SCROLL_MARGIN}>
        <DataManagementGroup
          description={t("Sources.Description")}
          icon={IconDatabaseImport}
          title={t("Sources.Title")}
        >
          <DataManagementBlock
            description={t("Sources.ContinuousDescription")}
            title={t("Sources.ContinuousTitle")}
          >
            <TileCardGrid minCardWidth={APP_TILE_MIN_WIDTH}>
              <BrowserExtensionTile />
            </TileCardGrid>
          </DataManagementBlock>

          <DataManagementBlock
            description={t("ImportContactsDescription")}
            id={SETTINGS_IMPORT_SECTION_ID}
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
          </DataManagementBlock>
        </DataManagementGroup>
      </CardSection>

      <Divider />

      <CardSection
        id={SETTINGS_DESTINATIONS_SECTION_ID}
        inheritPadding
        py="lg"
        style={SCROLL_MARGIN}
      >
        <DataManagementGroup
          description={t("Destinations.Description")}
          icon={IconDatabaseExport}
          title={t("Destinations.Title")}
        >
          <DataManagementBlock
            description={t("Export.Description")}
            id={SETTINGS_EXPORT_SECTION_ID}
            title={t("Export.SectionTitle")}
          >
            <TileCardGrid>
              <BonderyExportSection />
            </TileCardGrid>
          </DataManagementBlock>
        </DataManagementGroup>
      </CardSection>

      <Divider />

      <CardSection
        id={SETTINGS_CONNECTIONS_SECTION_ID}
        inheritPadding
        py="lg"
        style={SCROLL_MARGIN}
      >
        <DataManagementGroup
          description={t("Connections.Description")}
          icon={IconArrowsLeftRight}
          title={t("Connections.Title")}
        >
          <TileCardGrid minCardWidth={APP_TILE_MIN_WIDTH}>
            <McpTile apiBaseUrl={apiBaseUrl} />
            <CardDavTile />
          </TileCardGrid>
          <ApiKeysBlock apiBaseUrl={apiBaseUrl} />
        </DataManagementGroup>
      </CardSection>

      <Divider />

      {/* The privacy policy names Settings → Data management as the place of this switch. */}
      <CardSection
        id={SETTINGS_PRODUCT_ANALYTICS_SECTION_ID}
        inheritPadding
        py="lg"
        style={SCROLL_MARGIN}
      >
        <ProductAnalyticsSection />
      </CardSection>
    </SettingsSection>
  );
}
