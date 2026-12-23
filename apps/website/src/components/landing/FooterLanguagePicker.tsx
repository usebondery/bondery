"use client";

import {
  APP_LANGUAGES_DATA,
  getAppLanguageExonymKey,
  type I18nLanguageCookieOptions,
} from "@bondery/helpers/locale";
import { LanguagePicker } from "@bondery/mantine-next";
import {
  coerceSupportedLocale,
  SUPPORTED_LOCALES,
  type SupportedLocale,
} from "@bondery/schemas/locale";
import { usePathname, useRouter } from "next/navigation";
import { getInternalPath, getLocalizedPath } from "next-i18next";
import { routing } from "@/i18n.routing";
import { isEnglishOnlyInternalPath } from "@/lib/i18n/english-only-path";
import {
  useLanguagesTranslations,
  useWebsiteLandingTranslations,
} from "@/lib/i18n/generated/hooks";
import { persistI18nCookie } from "@/lib/i18n/persistI18nCookie";
import { routeAssert } from "@/lib/navigation/route/assert";

export type FooterLanguagePickerProps = {
  cookieOptions: I18nLanguageCookieOptions;
  lng: SupportedLocale;
};

export function FooterLanguagePicker({ cookieOptions, lng }: FooterLanguagePickerProps) {
  const tLanding = useWebsiteLandingTranslations();
  const tLanguages = useLanguagesTranslations();
  const pathname = usePathname();
  const router = useRouter();

  return (
    <LanguagePicker
      getLocalizedLabel={(lang) =>
        "label" in lang ? lang.label : tLanguages(getAppLanguageExonymKey(lang.value) as never)
      }
      languages={APP_LANGUAGES_DATA}
      onChange={(nextLng) => {
        if (!(SUPPORTED_LOCALES as readonly string[]).includes(nextLng)) {
          return;
        }
        const locale = coerceSupportedLocale(nextLng);
        persistI18nCookie(locale, cookieOptions);
        const { path: internalPath } = getInternalPath(pathname, routing);
        if (isEnglishOnlyInternalPath(internalPath)) {
          return;
        }
        const hash = typeof window !== "undefined" ? window.location.hash : "";
        router.push(routeAssert(getLocalizedPath(internalPath, locale, routing) + hash));
      }}
      placeholder={tLanding("LanguageSearch")}
      value={lng}
    />
  );
}
