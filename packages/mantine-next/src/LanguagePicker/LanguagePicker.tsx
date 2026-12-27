"use client";

import { filterBySearchQuery } from "@bondery/helpers";
import {
  APP_LANGUAGES_DATA,
  type AppLanguageData,
  type LanguageData,
} from "@bondery/helpers/locale";
import { DEFAULT_LOCALE } from "@bondery/schemas/locale";
import { IconLanguage } from "@tabler/icons-react";
import type { ReactElement, ReactNode } from "react";
import {
  SearchableComboboxPicker,
  SearchableComboboxPickerOption,
} from "#SearchableComboboxPicker/index.js";

type PickerLanguage = AppLanguageData | LanguageData;

function isWorldLanguage(language: PickerLanguage): language is LanguageData {
  return "label" in language;
}

export interface LanguagePickerProps {
  /** Accessible name of the target. It replaces the visible content, so include the value. */
  ariaLabel?: string;
  description?: ReactNode;
  disabled?: boolean;
  /** Override exonym resolution; app locales default to nativeName when omitted. */
  getLocalizedLabel?: (language: PickerLanguage) => string;
  initialValue?: string;
  label?: ReactNode;
  languages?: PickerLanguage[];
  loading?: boolean;
  onBlur?: (value: string) => void;
  onChange?: (value: string) => void;
  placeholder: string;
  value?: string;
}

export function LanguagePicker({
  value,
  initialValue = DEFAULT_LOCALE,
  onChange,
  onBlur,
  label,
  description,
  placeholder,
  languages = APP_LANGUAGES_DATA,
  getLocalizedLabel,
  loading = false,
  disabled = false,
  ariaLabel,
}: LanguagePickerProps): ReactElement {
  const language = value ?? initialValue;

  const getExonym = (lang: PickerLanguage): string => {
    if (getLocalizedLabel) {
      return getLocalizedLabel(lang);
    }
    if (isWorldLanguage(lang)) {
      return lang.label;
    }
    const nativeName = lang.nativeName.trim();
    return nativeName.length > 0 ? nativeName : lang.value;
  };

  const getLanguageItemText = (lang: PickerLanguage) => {
    const exonym = getExonym(lang);
    const nativeName = lang.nativeName.trim();

    const supporting = nativeName.length > 0 && exonym !== nativeName ? nativeName : undefined;

    return {
      main: exonym,
      supporting,
    };
  };

  const filterLanguages = (query: string) =>
    filterBySearchQuery(languages, query, (lang) => {
      const texts = [getExonym(lang), lang.nativeName, lang.value];
      if (isWorldLanguage(lang)) {
        texts.push(lang.label);
      }
      return texts;
    });

  const selectedLanguage = languages.find((lang) => lang.value === language);

  return (
    <SearchableComboboxPicker
      ariaLabel={ariaLabel}
      description={description}
      disabled={disabled}
      label={label}
      loading={loading}
      onBlur={onBlur}
      onChange={onChange}
      renderOptions={({ query, selectedValue }) =>
        filterLanguages(query).map((lang) => {
          const { main, supporting } = getLanguageItemText(lang);
          return (
            <SearchableComboboxPickerOption
              flag={lang.flag}
              isSelected={lang.value === selectedValue}
              key={lang.value}
              main={main}
              supporting={supporting}
              value={lang.value}
            />
          );
        })
      }
      searchPlaceholder={placeholder}
      targetFallback={language ?? placeholder}
      targetItem={
        selectedLanguage
          ? {
              flag: selectedLanguage.flag,
              ...getLanguageItemText(selectedLanguage),
            }
          : undefined
      }
      targetLeftSection={<IconLanguage size={16} />}
      value={language}
    />
  );
}
