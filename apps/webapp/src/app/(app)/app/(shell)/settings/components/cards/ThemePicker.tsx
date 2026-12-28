"use client";

import { getUserFacingError } from "@bondery/helpers/api";
import { errorNotificationTemplate, ThemePicker as SharedThemePicker } from "@bondery/mantine-next";
import type { ColorSchemePreference } from "@bondery/schemas";
import { notifications } from "@mantine/notifications";
import type { ReactNode } from "react";
import { useState } from "react";
import { useUserSession } from "@/components/shell/UserSessionProvider";
import { useCommonTranslations, useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { useUpdateSettingsMutation } from "@/lib/query/hooks/useSettings";

interface ThemePickerProps {
  initialValue: ColorSchemePreference;
  label?: ReactNode;
}

export function ThemePicker({ initialValue, label }: ThemePickerProps) {
  const t = useSettingsPageTranslations("Preferences");
  const tCommon = useCommonTranslations();
  const [value, setValue] = useState<ColorSchemePreference>(initialValue);
  const { applyUserSession } = useUserSession();
  const updateSettings = useUpdateSettingsMutation();

  const handleChange = async (nextValue: string) => {
    if (nextValue !== "light" && nextValue !== "dark" && nextValue !== "auto") {
      return;
    }

    const previousValue = value;
    setValue(nextValue);
    applyUserSession({ colorScheme: nextValue });

    try {
      await updateSettings.mutateAsync({ colorScheme: nextValue });
    } catch (error) {
      setValue(previousValue);
      applyUserSession({ colorScheme: previousValue });

      notifications.show(
        errorNotificationTemplate({
          description: getUserFacingError(error, tCommon),
          title: t("CouldNotUpdateTheme"),
        }),
      );
    }
  };

  return (
    <SharedThemePicker
      className="w-full"
      labels={{
        dark: t("Dark"),
        light: t("Light"),
        system: t("System"),
        title: label ?? t("Theme"),
      }}
      onChange={handleChange}
      value={value}
    />
  );
}
