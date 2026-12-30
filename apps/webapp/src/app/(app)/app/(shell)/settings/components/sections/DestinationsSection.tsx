"use client";

import { TileCardGrid } from "@bondery/mantine-next";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { BonderyExportSection } from "../cards/BonderyExportSection";
import { SettingsGroup } from "../layout/SettingsGroup";

/** Data that goes out of Bondery. */
export function DestinationsSection() {
  const t = useSettingsPageTranslations("DataManagement.Export");

  return (
    <SettingsGroup description={t("Description")} isPlain title={t("SectionTitle")}>
      <TileCardGrid>
        <BonderyExportSection />
      </TileCardGrid>
    </SettingsGroup>
  );
}
