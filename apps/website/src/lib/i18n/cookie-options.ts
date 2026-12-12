import { resolveCookieDomain } from "@bondery/helpers/auth/resolve-cookie-domain";
import type { CookieOptions } from "next-i18next/proxy";

function isLocalhostWebsiteUrl(websiteUrl: string | undefined): boolean {
  if (!websiteUrl?.trim()) {
    return true;
  }
  try {
    const hostname = new URL(websiteUrl.trim()).hostname.toLowerCase();
    return hostname === "localhost" || hostname === "127.0.0.1";
  } catch {
    return true;
  }
}

/** Edge-safe cookie attributes for the shared `i18next` locale cookie. */
export function buildI18nCookieOptions(websiteUrl: string | undefined): CookieOptions {
  const domain = resolveCookieDomain(websiteUrl);
  const options: CookieOptions = {
    path: "/",
    sameSite: "lax",
  };
  if (domain) {
    options.domain = domain;
  }
  if (!isLocalhostWebsiteUrl(websiteUrl)) {
    options.secure = true;
  }
  return options;
}
