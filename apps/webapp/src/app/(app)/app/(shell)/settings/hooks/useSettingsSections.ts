"use client";

import { useFeature } from "@/hooks/useFeature";
import {
  useSettingsPageTranslations,
  useTagsSettingsTranslations,
} from "@/lib/i18n/generated/hooks";
import type { SettingsSectionId } from "@/lib/navigation/settingsSections";
import { useSubscriptionQuery } from "@/lib/query/hooks/useSubscription";
import { settingsSectionTitles } from "../settingsSectionTitles";

/** Title of each section in the language of the user. */
export function useSettingsSectionTitles(): Record<SettingsSectionId, string> {
  const t = useSettingsPageTranslations();
  const tTags = useTagsSettingsTranslations();

  return settingsSectionTitles(t, tTags);
}

/**
 * True when Subscription has something to show: a plan, or the AI allowance. A deployment that
 * sells nothing and caps nothing has no such page (ADR 0038 section 7).
 */
export function useHasSubscriptionSection(): boolean {
  const billing = useFeature("billing");
  const { data: status } = useSubscriptionQuery();

  if (billing.isAvailable) {
    return true;
  }
  return Boolean(status?.aiQuotaEnforced && status.aiMessageLimit > 0);
}
