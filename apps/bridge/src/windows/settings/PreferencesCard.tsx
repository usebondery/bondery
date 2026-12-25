import { detachPromise } from "@bondery/helpers/async";
import {
  APP_LANGUAGES_DATA,
  getAppLanguageByValue,
  getAppLanguageExonymKey,
} from "@bondery/helpers/locale";
import { LanguagePicker } from "@bondery/mantine-next/LanguagePicker";
import { SettingsRow } from "@bondery/mantine-next/SettingsRow";
import { SettingsSection } from "@bondery/mantine-next/SettingsSection";
import { ThemePicker } from "@bondery/mantine-next/ThemePicker";
import { Box } from "@mantine/core";
import { IconAdjustmentsHorizontal, IconPalette, IconWorld } from "@tabler/icons-react";
import { useId } from "react";
import { useBridgeTranslations, useLanguagesTranslations } from "../../lib/i18n/generated/hooks";
import { useUiPreferences } from "../../lib/useUiPreferences";
import { cardRows } from "./rows";

/** The theme and the language, one row each, with the picker as the control. */
function PreferencesCard() {
  const t = useBridgeTranslations();
  const tLanguages = useLanguagesTranslations();
  const sectionId = useId();
  const { preferences, setLanguage, setTheme } = useUiPreferences();

  const loading = preferences === null;
  const localizedName = (code: string) => tLanguages(getAppLanguageExonymKey(code) as never);
  const current = preferences ? getAppLanguageByValue(preferences.language) : undefined;

  return (
    <SettingsSection
      icon={<IconAdjustmentsHorizontal size={20} />}
      id={sectionId}
      title={t("Preferences.Title")}
    >
      {cardRows([
        <SettingsRow
          control={
            preferences && (
              <ThemePicker
                hideTitle
                labels={{
                  dark: t("Preferences.Dark"),
                  light: t("Preferences.Light"),
                  system: t("Preferences.System"),
                  title: t("Preferences.Theme"),
                }}
                onChange={(theme) => detachPromise(setTheme(theme))}
                value={preferences.theme}
              />
            )
          }
          description={t("Preferences.ThemeHelp")}
          icon={<IconPalette size={18} />}
          key="theme"
          loading={loading}
          stackControl
          title={t("Preferences.Theme")}
        />,
        <SettingsRow
          control={
            preferences && (
              <Box w="14rem">
                <LanguagePicker
                  ariaLabel={`${t("Preferences.Language")}: ${current ? localizedName(current.value) : preferences.language}`}
                  getLocalizedLabel={(language) => localizedName(language.value)}
                  languages={APP_LANGUAGES_DATA}
                  onChange={(language) => detachPromise(setLanguage(language))}
                  placeholder={t("Preferences.LanguageSearch")}
                  value={preferences.language}
                />
              </Box>
            )
          }
          description={t("Preferences.LanguageHelp")}
          icon={<IconWorld size={18} />}
          key="language"
          loading={loading}
          stackControl
          title={t("Preferences.Language")}
        />,
      ])}
    </SettingsSection>
  );
}

export { PreferencesCard };
