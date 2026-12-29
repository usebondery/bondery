"use client";

import { PageHeader } from "@/components/shell/PageHeader";
import { routeSettings } from "@/lib/navigation/route/settings";
import type { SettingsSectionId } from "@/lib/navigation/settingsSections";
import { useSettingsSectionTitles } from "../../hooks/useSettingsSections";
import classes from "./SettingsFrame.module.css";
import { settingsSectionIcons } from "./settingsSectionIcons";

/** Title of the open section. The back button shows only where the menu is a page of its own. */
export function SettingsSectionHeader({ section }: { section: SettingsSectionId }) {
  const titles = useSettingsSectionTitles();

  return (
    <PageHeader
      backClassName={classes["back"] ?? ""}
      backHref={routeSettings()}
      icon={settingsSectionIcons[section]}
      title={titles[section]}
    />
  );
}
