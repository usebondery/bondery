"use client";

import { WEBAPP_ROUTES } from "@bondery/helpers/globals/paths";
import { AnchorLink } from "@bondery/mantine-next";
import { Text } from "@mantine/core";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { routeAssert } from "@/lib/navigation/route/assert";
import { SETTINGS_SYNC_SECTION_ID } from "../../settingsSectionIds";

export function BridgeImportCrossLink({ onNavigate }: { onNavigate: () => void }) {
  const t = useSettingsPageTranslations("DataManagement.Sync");

  return (
    <Text size="sm" ta="center">
      {t("ImportCrossLink")}{" "}
      <AnchorLink
        href={routeAssert(`${WEBAPP_ROUTES.SETTINGS}#${SETTINGS_SYNC_SECTION_ID}`)}
        onClick={onNavigate}
      >
        {t("ImportCrossLinkAction")}
      </AnchorLink>
    </Text>
  );
}
