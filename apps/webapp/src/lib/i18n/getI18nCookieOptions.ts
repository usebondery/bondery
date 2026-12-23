"use client";

import { resolveCookieDomain } from "@bondery/helpers/auth/resolve-cookie-domain";
import type { I18nLanguageCookieOptions } from "@bondery/helpers/locale";
import { getWebappRuntimeConfigSync } from "@/lib/platform/runtimeConfig.client";

const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60;

/** Cookie scope shared with the marketing site (`i18next` on the parent domain). */
export function getI18nCookieOptions(): I18nLanguageCookieOptions {
  const { webappUrl } = getWebappRuntimeConfigSync();
  const secure =
    typeof window !== "undefined"
      ? window.location.protocol === "https:"
      : webappUrl.startsWith("https://");

  return {
    domain: resolveCookieDomain(webappUrl),
    maxAge: ONE_YEAR_SECONDS,
    path: "/",
    sameSite: "lax",
    secure,
  };
}
