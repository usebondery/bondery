import { detachPromise } from "@bondery/helpers/async";
import {
  APP_LANGUAGES_DATA,
  getAppLanguageByValue,
  getAppLanguageExonymKey,
} from "@bondery/helpers/locale";
import { LanguagePicker } from "@bondery/mantine-next/LanguagePicker";
import { SettingsSection } from "@bondery/mantine-next/SettingsSection";
import { ThemePicker } from "@bondery/mantine-next/ThemePicker";
import { Box, Card, Stack } from "@mantine/core";
import { IconAdjustmentsHorizontal } from "@tabler/icons-react";
import { useId } from "react";
import { useBridgeTranslations, useLanguagesTranslations } from "../../lib/i18n/generated/hooks";
import { useUiPreferences } from "../../lib/useUiPreferences";

/** Theme and language, in the same form as the webapp card. */
function PreferencesCard() {
  const t = useBridgeTranslations();
  const sectionId = useId();

  return (
    <SettingsSection
      icon={<IconAdjustmentsHorizontal size={20} stroke={1.5} />}
      id={sectionId}
      title={t("Preferences.Title")}
    >
      <Card.Section inheritPadding py="md">
        <PreferenceFields />
      </Card.Section>
    </SettingsSection>
  );
}

function PreferenceFields() {
  const t = useBridgeTranslations();
  const tLanguages = useLanguagesTranslations();
  const { preferences, setLanguage, setTheme } = useUiPreferences();

  if (preferences === null) {
    return null;
  }
  const localizedName = (code: string) => tLanguages(getAppLanguageExonymKey(code) as never);
  const current = getAppLanguageByValue(preferences.language);

  return (
    <Stack gap="lg">
      <Box maw="24rem">
        <ThemePicker
          labels={{
            dark: t("Preferences.Dark"),
            light: t("Preferences.Light"),
            system: t("Preferences.System"),
            title: t("Preferences.Theme"),
          }}
          onChange={(theme) => detachPromise(setTheme(theme))}
          value={preferences.theme}
        />
      </Box>
      <Box maw="24rem">
        <LanguagePicker
          ariaLabel={`${t("Preferences.Language")}: ${current ? localizedName(current.value) : preferences.language}`}
          getLocalizedLabel={(language) => localizedName(language.value)}
          label={t("Preferences.Language")}
          languages={APP_LANGUAGES_DATA}
          onChange={(language) => detachPromise(setLanguage(language))}
          placeholder={t("Preferences.LanguageSearch")}
          value={preferences.language}
        />
      </Box>
    </Stack>
  );
}

export { PreferencesCard };
