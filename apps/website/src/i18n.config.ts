import { namespacesForPlatform, i18nConfig as sharedI18nConfig } from "@bondery/translations";
import type { I18nConfig } from "next-i18next/proxy";
import { routing } from "@/i18n.routing";
import { getWebsiteUrl, isDevelopment } from "@/lib/env";
import { buildI18nCookieOptions } from "@/lib/i18n/cookie-options";

/**
 * Edge-safe subset for `createProxy`. No disk `resourceLoader`.
 * Server render uses the default export from `i18n.config.server.ts`.
 */
export const i18nProxyConfig = {
  ...routing,
  cookieName: "i18next",
  cookieOptions: buildI18nCookieOptions(getWebsiteUrl()),
  defaultNS: sharedI18nConfig.defaultNS,
  fallbackLng: sharedI18nConfig.fallbackLng,
  i18nextOptions: {
    interpolation: sharedI18nConfig.interpolation,
    keySeparator: sharedI18nConfig.keySeparator,
    nsSeparator: sharedI18nConfig.nsSeparator,
  },
  // Empty on purpose: the website proxy calls this library only for paths under `[lng]`
  // (`isLocalizedPath`), and the proxy matcher already drops api, _next/static and _next/image.
  ignoredPaths: [],
  ns: namespacesForPlatform("website"),
  persistCookie: true,
  reloadOnPrerender: isDevelopment(),
} satisfies I18nConfig;
