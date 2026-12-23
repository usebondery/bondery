"use client";

import { TileCard } from "@bondery/mantine-next";
import type { VCardSourceId } from "@bondery/schemas";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { ImportSourceLogo } from "../import/ImportSourceLogo";
import { vcardSourceDescription, vcardSourceTitle } from "../import/vcard-import-copy";
import { openVCardImportModal } from "../modals/openVCardImportModal";

export function ImportSourceTile({ sourceId }: { sourceId: VCardSourceId }) {
  const t = useSettingsPageTranslations("DataManagement.VCardImport");
  const tDataManagement = useSettingsPageTranslations("DataManagement");

  return (
    <TileCard
      actionLabel={t("ImportAction")}
      caption={tDataManagement("CategoryContacts")}
      description={vcardSourceDescription(t, sourceId)}
      icon={<ImportSourceLogo size={32} sourceId={sourceId} />}
      onClick={() => openVCardImportModal({ source: sourceId })}
      title={vcardSourceTitle(t, sourceId)}
      variant="link"
    />
  );
}
