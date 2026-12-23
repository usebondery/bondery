import {
  DEFAULT_LOCALE,
  intlTagForLocale,
  SUPPORTED_LOCALES,
  type SupportedLocale,
} from "@bondery/schemas/locale";
import { getLocalizedPath } from "next-i18next";
import { routing } from "@/i18n.routing";

export function openGraphLocaleFor(lng: SupportedLocale): string {
  return intlTagForLocale(lng).replaceAll("-", "_");
}

export function openGraphAlternateLocales(lng: SupportedLocale): string[] {
  return SUPPORTED_LOCALES.filter((locale) => locale !== lng).map((locale) =>
    openGraphLocaleFor(locale),
  );
}

/** Relative hreflang alternates for an internal path (`/`, `/contact`, …). */
export function buildLanguageAlternates(internalPath: string): Record<string, string> {
  const languages: Record<string, string> = {};
  for (const locale of SUPPORTED_LOCALES) {
    languages[locale] = getLocalizedPath(internalPath, locale, routing);
  }
  languages["x-default"] = getLocalizedPath(internalPath, DEFAULT_LOCALE, routing);
  return languages;
}
