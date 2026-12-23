const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60;

/** Attributes aligned with next-i18next `useChangeLanguage` cookie serialization. */
export interface I18nLanguageCookieOptions {
  cookieName?: string;
  domain?: string;
  maxAge?: number;
  path?: string;
  sameSite?: "lax" | "none" | "strict";
  secure?: boolean;
}

/**
 * Build a `document.cookie` assignment string for the UI language cookie.
 * Matches next-i18next `useChangeLanguage` in appRouter/client.
 */
export function serializeI18nLanguageCookie(
  lng: string,
  options: I18nLanguageCookieOptions = {},
): string {
  const {
    cookieName = "i18next",
    domain,
    secure,
    sameSite = "lax",
    path = "/",
    maxAge = ONE_YEAR_SECONDS,
  } = options;

  const sameSiteToken = `${sameSite.slice(0, 1).toUpperCase()}${sameSite.slice(1)}`;
  let cookie = `${cookieName}=${lng};path=${path};max-age=${maxAge};SameSite=${sameSiteToken}`;
  if (domain) {
    cookie += `;domain=${domain}`;
  }
  if (secure) {
    cookie += ";Secure";
  }
  return cookie;
}
