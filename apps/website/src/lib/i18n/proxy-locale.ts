import { DEFAULT_LOCALE, SUPPORTED_LOCALES, type SupportedLocale } from "@bondery/schemas/locale";
import { LOCALIZED_INTERNAL_PATHS } from "@/i18n.routing";
import { ENGLISH_ONLY_SEGMENTS } from "@/lib/i18n/english-only-path";

const FIRST_SEGMENT = /^\/(?<segment>[^/]+)(?:\/|$)/u;
const PREFIXED_REST = /^\/(?<segment>[^/]+)\/(?<rest>.+)$/u;
/**
 * Last segment of a Next.js metadata image route: `opengraph-image` or `twitter-image`, with the
 * hash suffix Next adds when the path holds a route group (`(marketing)`): `opengraph-image-k36u8f`.
 */
const METADATA_IMAGE_SEGMENT = /^(?:opengraph|twitter)-image(?:-[0-9a-z]{1,6})?$/u;
/** Same pattern as `LANGUAGE_TAG` in `next-i18next/proxy`: `en`, `en-gb`, `zh-hant-tw`. */
const LANGUAGE_TAG = /^[a-z]{2,3}(?:-[a-z]{4}-(?:[a-z]{2}|\d{3})|-(?:[a-z]{2}|\d{3}))?$/iu;

/**
 * True when the first segment is a locale that `next-i18next` accepts. It mirrors the library's
 * `findLocaleInPath`: a supported code in any case (including the default `en`), or a language
 * tag with a region or script that resolves to one (`cs-CZ`, which the library redirects to `/cs`).
 * A segment such as `/it-jobs` is a route, not a locale.
 */
function hasLocaleSegment(pathname: string): boolean {
  const segment = pathname.match(FIRST_SEGMENT)?.groups?.["segment"]?.toLowerCase();
  if (!segment) {
    return false;
  }
  const supported = SUPPORTED_LOCALES.map((locale) => locale.toLowerCase());
  if (supported.includes(segment)) {
    return true;
  }
  if (!LANGUAGE_TAG.test(segment)) {
    return false;
  }
  const parts = segment.split("-");
  const scriptTag = parts.length > 2 ? parts.slice(0, -1).join("-") : undefined;
  return supported.some((locale) => locale === scriptTag || locale === parts[0]);
}

/** True for an internal localized path or a path below it, such as `/contact/opengraph-image`. */
function isLocalizedInternalPath(pathname: string): boolean {
  return LOCALIZED_INTERNAL_PATHS.some((internal) =>
    internal === "/"
      ? pathname === "/"
      : pathname === internal || pathname.startsWith(`${internal}/`),
  );
}

/**
 * True for the image route of a page under `src/app/[lng]` at the URL Next.js emits in `og:image`:
 * `/<locale>/<internal path>/opengraph-image-<hash>`, the default `en` included
 * (`/en/contact/opengraph-image-395rii`, `/cs/opengraph-image-k36u8f`).
 *
 * Next fills the `[lng]` param and keeps the internal folder name, so this URL is the real route
 * and never a page URL. A crawler requests it as written. The library would redirect `/en/...`
 * to the unprefixed path (a 307 that crawlers do not follow for previews) and does not know
 * `/cs/contact/...` under the translated slug, so the proxy must leave the path alone.
 */
function isLocaleMetadataImagePath(pathname: string): boolean {
  const [locale, ...rest] = pathname.split("/").filter(Boolean);
  const last = rest.at(-1);
  return (
    locale !== undefined &&
    last !== undefined &&
    (SUPPORTED_LOCALES as readonly string[]).includes(locale) &&
    METADATA_IMAGE_SEGMENT.test(last)
  );
}

/**
 * True when `next-i18next` must handle the path: a page under `src/app/[lng]` (`/`, `/contact`)
 * or any path with a locale prefix, the default `en` included, so the library can redirect
 * `/en/contact` to `/contact`. The image route of such a page is not handled by the library
 * (see `isLocaleMetadataImagePath`).
 *
 * Every other path is a route outside `[lng]`. The library would rewrite it to `/en/<path>`,
 * where no page exists, so the proxy must not call it. Translated slugs such as `/kontakt` are
 * not localized without a locale prefix.
 */
export function isLocalizedPath(pathname: string): boolean {
  if (isLocaleMetadataImagePath(pathname)) {
    return false;
  }
  return isLocalizedInternalPath(pathname) || hasLocaleSegment(pathname);
}

/** Unprefixed marketing paths that honor the locale cookie redirect. */
export function isCookieRedirectMarketingPath(pathname: string): boolean {
  return LOCALIZED_INTERNAL_PATHS.includes(pathname);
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
