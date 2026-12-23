import {
  coerceSupportedLocale,
  DEFAULT_LOCALE,
  SUPPORTED_LOCALES,
  type SupportedLocale,
  supportedLocaleSchema,
} from "@bondery/schemas/locale/supported-locale";

/**
 * Parse Accept-Language (with optional q weights) and return the best supported locale.
 */
export function resolveLocaleFromAcceptLanguageHeader(acceptLanguage: string): SupportedLocale {
  const languages = acceptLanguage
    .split(",")
    .map((lang) => {
      const [code = "", priority] = lang.trim().split(";q=");
      return {
        code: code.split("-").at(0)?.toLowerCase() ?? "",
        priority: priority ? Number.parseFloat(priority) : 1,
      };
    })
    .sort((a, b) => b.priority - a.priority);

  for (const { code } of languages) {
    if ((SUPPORTED_LOCALES as readonly string[]).includes(code)) {
      return coerceSupportedLocale(code);
    }
  }

  return DEFAULT_LOCALE;
}

export function resolveLocaleFromAcceptLanguage(headers: Headers): SupportedLocale {
  return resolveLocaleFromAcceptLanguageHeader(headers.get("accept-language") ?? "");
}

/**
 * Parse the `i18next` cookie value when it is a supported locale code.
 */
export function resolveI18nextCookieLanguage(
  raw: string | undefined | null,
): SupportedLocale | null {
  if (!raw?.trim()) {
    return null;
  }

  const [normalized] = raw.trim().toLowerCase().split("-");
  const parsed = supportedLocaleSchema.safeParse(normalized);
  return parsed.success ? parsed.data : null;
}

/**
 * Prefer session language, then `i18next` cookie, then Accept-Language.
 */
export function resolveRequestLocale(
  headers: Headers,
  sessionLanguage?: SupportedLocale | null,
  cookieLanguage?: SupportedLocale | null,
): SupportedLocale {
  if (sessionLanguage) {
    return sessionLanguage;
  }

  if (cookieLanguage) {
    return cookieLanguage;
  }

  return resolveLocaleFromAcceptLanguage(headers);
}
