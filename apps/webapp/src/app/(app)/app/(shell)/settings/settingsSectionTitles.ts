import type { TranslateFn } from "@bondery/translations";
import type { SettingsSectionId } from "@/lib/navigation/settingsSections";

/** Title of each section, for the menu, the page header and the browser tab. */
export function settingsSectionTitles(
  t: TranslateFn<"SettingsPage">,
  tTags: TranslateFn<"TagsSettings">,
): Record<SettingsSectionId, string> {
  return {
    advanced: t("Navigation.Advanced"),
    connections: t("DataManagement.Connections.Title"),
    destinations: t("DataManagement.Destinations.Title"),
    preferences: t("Preferences.Title"),
    profile: t("Profile.Title"),
    sources: t("DataManagement.Sources.Title"),
    subscription: t("Subscription.Title"),
    tags: tTags("Title"),
  };
}
