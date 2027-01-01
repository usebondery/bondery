"use client";

import { ThemePicker, type ThemePreference } from "@bondery/mantine-next";
import { useMantineColorScheme } from "@mantine/core";
import { useWebsiteLandingTranslations } from "@/lib/i18n/generated/hooks";

function isThemePreference(value: string): value is ThemePreference {
  return value === "light" || value === "dark" || value === "auto";
}

export function FooterThemePicker() {
  const tFooter = useWebsiteLandingTranslations("Footer");
  const { colorScheme, setColorScheme } = useMantineColorScheme();
  const value: ThemePreference = isThemePreference(colorScheme) ? colorScheme : "auto";

  return (
    <ThemePicker
      ariaLabel={tFooter("Theme.Aria")}
      labels={{
        dark: tFooter("Theme.Dark"),
        light: tFooter("Theme.Light"),
        system: tFooter("Theme.System"),
        title: null,
      }}
      onChange={setColorScheme}
      value={value}
    />
  );
}
