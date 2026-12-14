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

/**
 * Internal paths of the pages under `src/app/[lng]`: the home page and each translated route.
 * `next-i18next` rewrites an unprefixed request for one of them to `/<locale>/<path>`.
 *
 * This is the only list of localized pages. Every other path, such as `/docs`, a route handler
 * or a metadata file, lives outside `[lng]` and passes through the proxy untouched, so a new
 * route there needs no entry. A test checks that `src/app/[lng]` holds exactly these routes.
 */
export const LOCALIZED_INTERNAL_PATHS: readonly string[] = ["/", ...Object.keys(routing.pathnames)];
