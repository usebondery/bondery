"use client";

import { IconEye, IconShieldCheck } from "@tabler/icons-react";
import type { SearchableOptionSelectOption } from "@/components/shared/SearchableOptionSelect";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";

export function useApiKeyPermissionOptions(): SearchableOptionSelectOption[] {
  const t = useSettingsPageTranslations("ApiKeys");

  return [
    {
      description: t("PermissionReadDescription"),
      icon: <IconEye size={16} stroke={1.5} />,
      label: t("PermissionReadLabel"),
      value: "read",
    },
    {
      description: t("PermissionFullDescription"),
      icon: <IconShieldCheck size={16} stroke={1.5} />,
      label: t("PermissionFullLabel"),
      value: "full",
    },
  ];
}
