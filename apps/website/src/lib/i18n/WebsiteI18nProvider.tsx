"use client";

import { i18nConfig, SUPPORTED_LOCALES, type SupportedLocale } from "@bondery/translations";
import type { Resource } from "i18next";
import { I18nProvider } from "next-i18next/client";
import type { ReactNode } from "react";

interface WebsiteI18nProviderProps {
  children: ReactNode;
  locale: SupportedLocale;
  resources: Resource;
}

export function WebsiteI18nProvider({ children, locale, resources }: WebsiteI18nProviderProps) {
  return (
    <I18nProvider
      defaultNS={i18nConfig.defaultNS}
      fallbackLng={i18nConfig.fallbackLng}
      i18nextOptions={{
        interpolation: i18nConfig.interpolation,
        keySeparator: i18nConfig.keySeparator,
        nsSeparator: i18nConfig.nsSeparator,
        partialBundledLanguages: true,
      }}
      language={locale}
      resources={resources}
      supportedLngs={[...SUPPORTED_LOCALES]}
    >
      {children}
    </I18nProvider>
  );
}
