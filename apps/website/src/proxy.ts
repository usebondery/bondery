import { buildSecurityHeaders } from "@bondery/helpers/security";
import { DEFAULT_LOCALE } from "@bondery/schemas/locale";
import { NextRequest, NextResponse, type ProxyConfig } from "next/server";
import { getLocalizedPath } from "next-i18next";
import { createProxy } from "next-i18next/proxy";
import { i18nProxyConfig } from "@/i18n.config";
import {
  englishOnlyPrefixedRedirectTarget,
  findNonDefaultLocalePrefix,
  isCookieRedirectMarketingPath,
  parseI18nextCookie,
} from "@/lib/i18n/proxy-locale";
import { buildWebsiteCsp } from "@/lib/security/websiteCsp";

const i18nProxy = createProxy(i18nProxyConfig);

function applySecurityHeaders(
  response: NextResponse,
  csp: string,
  reportOnlyCsp: string,
  reportEndpoint: string,
) {
  for (const [name, value] of Object.entries(
    buildSecurityHeaders({ csp, reportEndpoint, reportOnlyCsp }),
  )) {
    response.headers.set(name, value);
  }
  return response;
}

function redirectWithSecurity(
  request: NextRequest,
  targetPathname: string,
  csp: string,
  reportOnlyCsp: string,
  reportEndpoint: string,
): NextResponse {
  const redirectUrl = request.nextUrl.clone();
  redirectUrl.pathname = targetPathname;
  const response = NextResponse.redirect(redirectUrl);
  return applySecurityHeaders(response, csp, reportOnlyCsp, reportEndpoint);
}

function requestWithCsp(request: NextRequest, csp: string, nonce: string): NextRequest {
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", csp);
  if (!request.cookies.get(i18nProxyConfig.cookieName ?? "i18next")?.value) {
    headers.delete("accept-language");
  }
  return new NextRequest(request.url, {
    headers,
    method: request.method,
  });
}

/**
 * Locale routing via next-i18next, with CSP and nonce on every response.
 */
export function proxy(request: NextRequest) {
  const { csp, nonce, reportOnlyCsp, reportEndpoint } = buildWebsiteCsp();
  const { pathname } = request.nextUrl;

  const englishOnlyTarget = englishOnlyPrefixedRedirectTarget(pathname);
  const reportUrl = reportEndpoint ?? "";
  if (englishOnlyTarget) {
    return redirectWithSecurity(request, englishOnlyTarget, csp, reportOnlyCsp, reportUrl);
  }

  const cookieLng = parseI18nextCookie(
    request.headers.get("cookie"),
    i18nProxyConfig.cookieName ?? "i18next",
  );
  const hasLocalePrefix = findNonDefaultLocalePrefix(pathname) !== undefined;
  const hasDefaultLocalePrefix =
    pathname === `/${DEFAULT_LOCALE}` || pathname.startsWith(`/${DEFAULT_LOCALE}/`);

  if (
    cookieLng &&
    isCookieRedirectMarketingPath(pathname) &&
    !hasLocalePrefix &&
    !hasDefaultLocalePrefix
  ) {
    const localizedPath = getLocalizedPath(pathname, cookieLng, i18nProxyConfig);
    return redirectWithSecurity(request, localizedPath, csp, reportOnlyCsp, reportUrl);
  }

  const strippedRequest = requestWithCsp(request, csp, nonce);
  const i18nResponse = i18nProxy(strippedRequest);
  return applySecurityHeaders(i18nResponse, csp, reportOnlyCsp, reportUrl);
}

/**
 * Next.js reads a `config` export, not `proxyConfig`. The wrong name is
 * silently ignored, which left every route unmatched and dropped the CSP.
 */
export const config: ProxyConfig = {
  matcher: [
    {
      missing: [
        { key: "next-router-prefetch", type: "header" },
        { key: "purpose", type: "header", value: "prefetch" },
      ],
      source: "/((?!api|_next/static|_next/image|favicon.ico).*)",
    },
  ],
};
