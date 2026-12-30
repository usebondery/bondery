"use client";

import { Skeleton, Stack } from "@mantine/core";
import { IconSettings } from "@tabler/icons-react";
import { usePathname } from "next/navigation";
import { PageHeader } from "@/components/shell/PageHeader";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { routeSettings } from "@/lib/navigation/route/settings";
import { DEFAULT_SETTINGS_SECTION, SETTINGS_SECTION_IDS } from "@/lib/navigation/settingsSections";
import { SettingsBlock, SettingsGroup } from "../layout/SettingsGroup";
import { SettingsSectionHeader } from "../nav/SettingsSectionHeader";

const MENU_GROUPS = [
  { id: "person", rows: 1 },
  { id: "general", rows: 4 },
  { id: "data", rows: 3 },
  { id: "support", rows: 4 },
];

/** The menu before its data is there. The title is real, so it does not move. */
export function SettingsMenuSkeleton() {
  const t = useSettingsPageTranslations();

  return (
    <>
      <PageHeader icon={IconSettings} title={t("Title")} />
      <Stack gap="lg">
        {MENU_GROUPS.map(({ id, rows }) => (
          <Skeleton height={rows * 52} key={id} radius="md" />
        ))}
      </Stack>
    </>
  );
}

/** Two groups of rows, for any section. */
export function SettingsRowsSkeleton() {
  return (
    <Stack gap="xl">
      {[2, 3].map((rows) => (
        <SettingsGroup key={rows}>
          {Array.from({ length: rows }, (_, row) => row).map((row) => (
            <SettingsBlock key={row}>
              <Skeleton height={36} radius="sm" />
            </SettingsBlock>
          ))}
        </SettingsGroup>
      ))}
    </Stack>
  );
}

/** Real section title with placeholder rows, while the section page loads. */
export function SettingsSectionSkeleton() {
  const pathname = usePathname();
  const section =
    SETTINGS_SECTION_IDS.find((id) => pathname === routeSettings(id)) ?? DEFAULT_SETTINGS_SECTION;

  return (
    <>
      <SettingsSectionHeader section={section} />
      <SettingsRowsSkeleton />
    </>
  );
}
