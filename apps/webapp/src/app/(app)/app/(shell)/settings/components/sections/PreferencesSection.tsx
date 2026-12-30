// biome-ignore-all lint/nursery/useReactCompiler: intentional ref sync and controlled local state for React Compiler
"use client";

import { getUserFacingError } from "@bondery/helpers/api";
import { detachPromise } from "@bondery/helpers/async";
import { APP_LANGUAGES_DATA, getAppLanguageExonymKey } from "@bondery/helpers/locale";
import {
  countryToCallingCode,
  findTelephonePrefixOption,
  TELEPHONE_PREFIX_OPTIONS,
} from "@bondery/helpers/phone";
import { errorNotificationTemplate, LanguagePicker } from "@bondery/mantine-next";
import type {
  ColorSchemePreference,
  DateFormatPreference,
  TimeFormatPreference,
  UserSettings,
} from "@bondery/schemas";
import { coerceDateFormatPreference } from "@bondery/schemas/locale";
import type { SupportedLocale } from "@bondery/translations";
import { coerceSupportedLocale, DEFAULT_LOCALE } from "@bondery/translations";
import { Stack } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useEffect, useState } from "react";
import { DefaultPhoneCountryPicker } from "@/components/shared/DefaultPhoneCountryPicker";
import { TimezonePicker } from "@/components/shared/TimezonePicker";
import {
  useCommonTranslations,
  useLanguagesTranslations,
  useSettingsPageTranslations,
} from "@/lib/i18n/generated/hooks";
import { useApplyUserLanguage } from "@/lib/i18n/useApplyUserLanguage";
import { useSettingsQuery, useUpdateSettingsMutation } from "@/lib/query/hooks/useSettings";
import { DateFormatPicker } from "../cards/DateFormatPicker";
import { ReminderTimePicker } from "../cards/ReminderTimePicker";
import {
  buildReminderSendHourPayload,
  reminderSendHourToPickerValue,
} from "../cards/reminderTimeValue";
import { ThemePicker } from "../cards/ThemePicker";
import { TimeFormatPicker } from "../cards/TimeFormatPicker";
import { SettingsGroup } from "../layout/SettingsGroup";
import { SettingsRow } from "../layout/SettingsRow";

const TIME_24H_OPTIONAL_SECONDS = /^(?<group1>[01]\d|2[0-3]):[0-5]\d(?<group2>:[0-5]\d)?$/u;

function callingPrefixFromCountry(country: string | null): string {
  if (!country) {
    return "";
  }
  const normalized = country.trim().toUpperCase();
  const byCountry = TELEPHONE_PREFIX_OPTIONS.find(
    (option) => option.countryCode.toUpperCase() === normalized,
  );
  if (byCountry) {
    return byCountry.value;
  }
  return countryToCallingCode(country) ?? "";
}

function countryCodeFromCallingPrefix(prefix: string): string | null {
  return findTelephonePrefixOption(prefix)?.countryCode ?? null;
}

function parseSettingsPreferences(settings: UserSettings): {
  colorScheme: ColorSchemePreference;
  defaultPhoneCountry: string | null;
  language: SupportedLocale;
  reminderSendHour: string;
  timeFormat: TimeFormatPreference;
  dateFormat: DateFormatPreference;
  timezone: string;
} {
  const timezone = typeof settings.timezone === "string" ? settings.timezone : "UTC";
  const reminderSendHour =
    typeof settings.reminderSendHour === "string" &&
    TIME_24H_OPTIONAL_SECONDS.test(settings.reminderSendHour)
      ? settings.reminderSendHour
      : "08:00:00";
  const timeFormat: TimeFormatPreference = settings.timeFormat === "12h" ? "12h" : "24h";
  const dateFormat = coerceDateFormatPreference(
    typeof settings.dateFormat === "string" ? settings.dateFormat : "locale",
  );
  const rawLanguage = typeof settings.language === "string" ? settings.language : DEFAULT_LOCALE;
  const language = coerceSupportedLocale(rawLanguage);
  const colorScheme: ColorSchemePreference =
    settings.colorScheme === "light" ||
    settings.colorScheme === "dark" ||
    settings.colorScheme === "auto"
      ? settings.colorScheme
      : "auto";
  const defaultPhoneCountry =
    typeof settings.defaultPhoneCountry === "string" ? settings.defaultPhoneCountry : null;

  return {
    colorScheme,
    dateFormat,
    defaultPhoneCountry,
    language,
    reminderSendHour,
    timeFormat,
    timezone,
  };
}

export function PreferencesSection() {
  const t = useSettingsPageTranslations("Preferences");
  const tCommon = useCommonTranslations();
  const tLanguages = useLanguagesTranslations();
  const { data: settingsResult } = useSettingsQuery();
  const settingsData = settingsResult?.data;
  const preferences = settingsData ? parseSettingsPreferences(settingsData) : undefined;

  const updateSettings = useUpdateSettingsMutation();
  const applyUserLanguage = useApplyUserLanguage();
  const [language, setLanguage] = useState(preferences?.language ?? DEFAULT_LOCALE);
  const [savedLanguage, setSavedLanguage] = useState(preferences?.language ?? DEFAULT_LOCALE);
  const [timezone, setTimezone] = useState(preferences?.timezone ?? "UTC");
  const [savedTimezone, setSavedTimezone] = useState(preferences?.timezone ?? "UTC");
  const [timeFormat, setTimeFormat] = useState<TimeFormatPreference>(
    preferences?.timeFormat ?? "24h",
  );
  const [savedTimeFormat, setSavedTimeFormat] = useState<TimeFormatPreference>(
    preferences?.timeFormat ?? "24h",
  );
  const [dateFormat, setDateFormat] = useState<DateFormatPreference>(
    preferences?.dateFormat ?? "locale",
  );
  const [savedDateFormat, setSavedDateFormat] = useState<DateFormatPreference>(
    preferences?.dateFormat ?? "locale",
  );
  const [reminderHour, setReminderHour] = useState(() =>
    reminderSendHourToPickerValue(preferences?.reminderSendHour ?? "08:00:00"),
  );
  const [savedReminderHour, setSavedReminderHour] = useState(() =>
    reminderSendHourToPickerValue(preferences?.reminderSendHour ?? "08:00:00"),
  );
  const [defaultPhonePrefix, setDefaultPhonePrefix] = useState(() =>
    callingPrefixFromCountry(preferences?.defaultPhoneCountry ?? null),
  );
  const [savedDefaultPhoneCountry, setSavedDefaultPhoneCountry] = useState<string | null>(
    preferences?.defaultPhoneCountry ?? null,
  );

  useEffect(() => {
    if (!preferences) {
      return;
    }
    setLanguage(preferences.language);
    setSavedLanguage(preferences.language);
    setTimezone(preferences.timezone);
    setSavedTimezone(preferences.timezone);
    setTimeFormat(preferences.timeFormat);
    setSavedTimeFormat(preferences.timeFormat);
    setDateFormat(preferences.dateFormat);
    setSavedDateFormat(preferences.dateFormat);
    const nextReminderHour = reminderSendHourToPickerValue(preferences.reminderSendHour);
    setReminderHour(nextReminderHour);
    setSavedReminderHour(nextReminderHour);
    setDefaultPhonePrefix(callingPrefixFromCountry(preferences.defaultPhoneCountry));
    setSavedDefaultPhoneCountry(preferences.defaultPhoneCountry);
  }, [preferences]);

  const persistTimezone = async (nextTimezone: string) => {
    if (!nextTimezone || nextTimezone === savedTimezone) {
      return;
    }

    try {
      await updateSettings.mutateAsync({ timezone: nextTimezone });
      setSavedTimezone(nextTimezone);
    } catch (error) {
      setTimezone(savedTimezone);
      notifications.show(
        errorNotificationTemplate({
          description: getUserFacingError(error, tCommon),
          title: t("CouldNotUpdateTimezone"),
        }),
      );
    }
  };

  const persistDefaultPhoneCountry = async (nextPrefix: string) => {
    const nextCountry = countryCodeFromCallingPrefix(nextPrefix);
    if (!nextCountry || nextCountry === savedDefaultPhoneCountry) {
      return;
    }

    try {
      await updateSettings.mutateAsync({ defaultPhoneCountry: nextCountry });
      setSavedDefaultPhoneCountry(nextCountry);
    } catch (error) {
      setDefaultPhonePrefix(callingPrefixFromCountry(savedDefaultPhoneCountry));
      notifications.show(
        errorNotificationTemplate({
          description: getUserFacingError(error, tCommon),
          title: t("CouldNotUpdateDefaultPhoneCountry"),
        }),
      );
    }
  };

  const persistTimeFormat = async (nextFormat: TimeFormatPreference) => {
    if (nextFormat === savedTimeFormat) {
      return;
    }

    try {
      await updateSettings.mutateAsync({ timeFormat: nextFormat });
      setSavedTimeFormat(nextFormat);
    } catch (error) {
      setTimeFormat(savedTimeFormat);
      notifications.show(
        errorNotificationTemplate({
          description: getUserFacingError(error, tCommon),
          title: t("CouldNotUpdateTimeFormat"),
        }),
      );
    }
  };

  const persistDateFormat = async (nextFormat: DateFormatPreference) => {
    if (nextFormat === savedDateFormat) {
      return;
    }

    try {
      await updateSettings.mutateAsync({ dateFormat: nextFormat });
      setSavedDateFormat(nextFormat);
    } catch (error) {
      setDateFormat(savedDateFormat);
      notifications.show(
        errorNotificationTemplate({
          description: getUserFacingError(error, tCommon),
          title: t("CouldNotUpdateDateFormat"),
        }),
      );
    }
  };

  const persistReminderHour = async (nextPickerValue: string) => {
    const payload = buildReminderSendHourPayload(nextPickerValue);

    if (!payload.ok) {
      if (payload.kind === "invalid") {
        notifications.show(
          errorNotificationTemplate({
            description: t("InvalidReminderTime"),
            title: t("CouldNotUpdateReminderTime"),
          }),
        );
      } else {
        notifications.show(
          errorNotificationTemplate({
            description: payload.message,
            title: t("CouldNotUpdateReminderTime"),
          }),
        );
      }
      setReminderHour(savedReminderHour);
      return;
    }

    if (payload.pickerValue === savedReminderHour) {
      setReminderHour(payload.pickerValue);
      return;
    }

    try {
      await updateSettings.mutateAsync({
        reminderSendHour: payload.apiTime,
      });

      setSavedReminderHour(payload.pickerValue);
      setReminderHour(payload.pickerValue);
    } catch (error) {
      setReminderHour(savedReminderHour);
      notifications.show(
        errorNotificationTemplate({
          description: getUserFacingError(error, tCommon),
          title: t("CouldNotUpdateReminderTime"),
        }),
      );
    }
  };

  const persistLanguage = async (nextLanguage: string) => {
    if (!nextLanguage || nextLanguage === savedLanguage) {
      return;
    }

    try {
      await updateSettings.mutateAsync({ language: nextLanguage });
      setSavedLanguage(nextLanguage);
      await applyUserLanguage(nextLanguage as SupportedLocale);
    } catch (error) {
      setLanguage(savedLanguage);
      notifications.show(
        errorNotificationTemplate({
          description: getUserFacingError(error, tCommon),
          title: t("CouldNotUpdateLanguage"),
        }),
      );
    }
  };

  if (!preferences) {
    return null;
  }

  return (
    <Stack gap="xl">
      <SettingsGroup>
        <SettingsRow kind="field" title={t("Theme")}>
          <ThemePicker initialValue={preferences.colorScheme} />
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup>
        <SettingsRow kind="field" title={t("Language")}>
          <LanguagePicker
            getLocalizedLabel={(lang) => tLanguages(getAppLanguageExonymKey(lang.value) as never)}
            initialValue={preferences.language}
            languages={APP_LANGUAGES_DATA}
            onBlur={(nextLanguage) => {
              detachPromise(persistLanguage(nextLanguage));
            }}
            onChange={setLanguage}
            placeholder={t("LanguageSearch")}
            value={language}
          />
        </SettingsRow>
        <SettingsRow
          description={t("DefaultPhoneCountryTooltip")}
          kind="field"
          title={t("DefaultPhoneCountry")}
        >
          <DefaultPhoneCountryPicker
            onBlur={(nextPrefix) => {
              detachPromise(persistDefaultPhoneCountry(nextPrefix));
            }}
            onChange={setDefaultPhonePrefix}
            value={defaultPhonePrefix}
          />
        </SettingsRow>
        <SettingsRow description={t("TimezoneTooltip")} kind="field" title={t("Timezone")}>
          <TimezonePicker
            onBlur={(value) => {
              detachPromise(persistTimezone(value));
            }}
            onChange={setTimezone}
            placeholder={t("TimezoneSearch")}
            value={timezone}
          />
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup>
        <SettingsRow description={t("ReminderTimeTooltip")} kind="field" title={t("ReminderTime")}>
          <ReminderTimePicker
            onBlur={() => {
              detachPromise(persistReminderHour(reminderHour));
            }}
            onChange={setReminderHour}
            timeFormat={timeFormat}
            value={reminderHour}
          />
        </SettingsRow>
        <SettingsRow kind="field" title={t("DateFormat")}>
          <DateFormatPicker
            onBlur={(nextFormat) => {
              detachPromise(persistDateFormat(nextFormat));
            }}
            onChange={setDateFormat}
            placeholder={t("DateFormatSearch")}
            value={dateFormat}
          />
        </SettingsRow>
        <SettingsRow kind="field" title={t("TimeFormat")}>
          <TimeFormatPicker
            onChange={(nextFormat) => {
              setTimeFormat(nextFormat);
              detachPromise(persistTimeFormat(nextFormat));
            }}
            value={timeFormat}
          />
        </SettingsRow>
      </SettingsGroup>
    </Stack>
  );
}
