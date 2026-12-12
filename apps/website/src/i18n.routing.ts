import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from "@bondery/schemas/locale";
import type { I18nConfig } from "next-i18next/proxy";

export const routing = {
  fallbackLng: DEFAULT_LOCALE,
  hideDefaultLocale: true,
  localeInPath: true,
  pathnames: {
    "/contact": {
      bg: "/kontakt",
      cs: "/kontakt",
      da: "/kontakt",
      de: "/kontakt",
      el: "/epikoinonia",
      es: "/contacto",
      et: "/kontakt",
      fi: "/yhteys",
      hr: "/kontakt",
      hu: "/kapcsolat",
      it: "/contatti",
      lt: "/kontaktai",
      lv: "/kontakti",
      nb: "/kontakt",
      pl: "/kontakt",
      pt: "/contacto",
      ru: "/kontakt",
      sk: "/kontakt",
      sl: "/kontakt",
      sr: "/kontakt",
      sv: "/kontakt",
      tr: "/iletisim",
      uk: "/kontakt",
    },
  },
  supportedLngs: [...SUPPORTED_LOCALES],
} satisfies I18nConfig;
