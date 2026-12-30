import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  getSettingsPageTranslations,
  getTagsSettingsTranslations,
} from "@/lib/i18n/generated/hooks.server";
import { staticPageTitle } from "@/lib/metadata/pageTitles";
import { isSettingsSectionId } from "@/lib/navigation/settingsSections";
import { SettingsClient } from "../SettingsClient";
import { settingsSectionTitles } from "../settingsSectionTitles";

interface SettingsSectionPageProps {
  params: Promise<{ section: string }>;
}

export async function generateMetadata({ params }: SettingsSectionPageProps): Promise<Metadata> {
  const { section } = await params;
  if (!isSettingsSectionId(section)) {
    return {};
  }
  const [t, tTags] = await Promise.all([
    getSettingsPageTranslations(),
    getTagsSettingsTranslations(),
  ]);
  return staticPageTitle(settingsSectionTitles(t, tTags)[section]);
}

export default async function SettingsSectionPage({ params }: SettingsSectionPageProps) {
  const { section } = await params;
  if (!isSettingsSectionId(section)) {
    notFound();
  }
  return <SettingsClient section={section} />;
}
