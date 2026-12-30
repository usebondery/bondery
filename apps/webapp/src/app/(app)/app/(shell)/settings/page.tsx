import type { Metadata } from "next";
import { getSettingsPageTranslations } from "@/lib/i18n/generated/hooks.server";
import { staticPageTitle } from "@/lib/metadata/pageTitles";
import { DEFAULT_SETTINGS_SECTION } from "@/lib/navigation/settingsSections";
import { SettingsClient } from "./SettingsClient";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getSettingsPageTranslations();
  return staticPageTitle(t("Title"));
}

/** The menu, which the layout renders. Desktop shows the first section beside it. */
export default function SettingsPage() {
  return <SettingsClient isMenuPage section={DEFAULT_SETTINGS_SECTION} />;
}
