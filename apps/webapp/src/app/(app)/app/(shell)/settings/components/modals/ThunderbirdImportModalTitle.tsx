"use client";

import { BrandMark, ModalTitle } from "@bondery/mantine-next";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";

export function ThunderbirdImportModalTitle() {
  const t = useSettingsPageTranslations("DataManagement.ThunderbirdImport");
  return <ModalTitle icon={<BrandMark name="thunderbird" size={20} />} text={t("ModalTitle")} />;
}
