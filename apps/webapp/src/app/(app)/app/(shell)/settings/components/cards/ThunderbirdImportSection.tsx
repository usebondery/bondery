"use client";

import { BrandMark, TileCard } from "@bondery/mantine-next";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { openThunderbirdImportModal } from "../modals/openThunderbirdImportModal";

export function ThunderbirdImportSection() {
  const t = useSettingsPageTranslations("DataManagement.ThunderbirdImport");
  const tDataManagement = useSettingsPageTranslations("DataManagement");

  return (
    <TileCard
      actionLabel={t("ImportAction")}
      caption={tDataManagement("CategoryContacts")}
      description={t("IntroDescription1")}
      icon={<BrandMark name="thunderbird" size={32} />}
      onClick={() => openThunderbirdImportModal()}
      title={t("Thunderbird")}
      variant="link"
    />
  );
}
