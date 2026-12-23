"use client";

import { ModalTitle } from "@bondery/mantine-next";
import type { VCardSourceId } from "@bondery/schemas";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { ImportSourceLogo } from "../import/ImportSourceLogo";
import { importSourceUi } from "../import/import-sources";

export function VCardImportModalTitle({ source }: { source: VCardSourceId }) {
  const t = useSettingsPageTranslations("DataManagement.VCardImport");
  return (
    <ModalTitle
      icon={<ImportSourceLogo size={20} sourceId={source} />}
      text={t("ModalTitle", { app: importSourceUi(source).brandName })}
    />
  );
}
