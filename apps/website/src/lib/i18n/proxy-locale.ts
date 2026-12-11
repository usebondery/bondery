import { DEFAULT_LOCALE, SUPPORTED_LOCALES, type SupportedLocale } from "@bondery/schemas/locale";

const ENGLISH_ONLY_SEGMENTS = /^(?:docs|blog|privacy|terms|security|about)(?:\/|$)/u;
const FIRST_SEGMENT = /^\/(?<segment>[^/]+)(?:\/|$)/u;
const PREFIXED_REST = /^\/(?<segment>[^/]+)\/(?<rest>.+)$/u;

/** Unprefixed marketing paths that honor the locale cookie redirect. */
export function isCookieRedirectMarketingPath(pathname: string): boolean {
  return pathname === "/" || pathname === "/contact";
}

export function findNonDefaultLocalePrefix(pathname: string): SupportedLocale | undefined {
  const match = pathname.match(FIRST_SEGMENT);
  const segment = match?.groups?.["segment"]?.toLowerCase();
  if (!segment) {
    return undefined;
  }
  for (const locale of SUPPORTED_LOCALES) {
    if (locale === DEFAULT_LOCALE) {
      continue;
    }
    if (locale.toLowerCase() === segment) {
      return locale;
    }
  }
  return undefined;
}

/**
 * `/de/docs/...` and similar prefixed English-only URLs redirect to the unprefixed path.
 */
export function englishOnlyPrefixedRedirectTarget(pathname: string): string | undefined {
  const match = pathname.match(PREFIXED_REST);
  const segment = match?.groups?.["segment"];
  const rest = match?.groups?.["rest"];
  if (!segment || !rest) {
    return undefined;
  }
  const locale = SUPPORTED_LOCALES.find(
    (lng) => lng !== DEFAULT_LOCALE && lng.toLowerCase() === segment.toLowerCase(),
  );
  if (!locale || !ENGLISH_ONLY_SEGMENTS.test(rest)) {
    return undefined;
  }
  return `/${rest}`;
}

export function parseI18nextCookie(
  cookieHeader: string | null,
  cookieName: string,
): SupportedLocale | undefined {
  if (!cookieHeader) {
    return undefined;
  }
  for (const part of cookieHeader.split(";")) {
    const [rawName, ...valueParts] = part.trim().split("=");
    if (rawName?.trim() !== cookieName) {
      continue;
    }
    const value = decodeURIComponent(valueParts.join("=")).trim();
    for (const locale of SUPPORTED_LOCALES) {
      if (locale === DEFAULT_LOCALE) {
        continue;
      }
      if (locale.toLowerCase() === value.toLowerCase()) {
        return locale;
      }
    }
  }
  return undefined;
}
