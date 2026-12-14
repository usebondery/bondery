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
  isLocalizedPath,
  parseI18nextCookie,
} from "@/lib/i18n/proxy-locale";
import { buildWebsiteCsp } from "@/lib/security/websiteCsp";

const i18nProxy = createProxy(i18nProxyConfig);

/**
 * Header that `next-i18next` sets on the request of a rewrite it makes (`/` to `/en`,
 * `/cs/kontakt` to `/cs/contact`).
 */
const I18N_REWRITTEN_HEADER = "x-i18next-rewritten";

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

/**
 * Copy of the request headers that carries the nonce and the policy. The root layout reads
 * `x-nonce` from the request to put the nonce on its inline scripts.
 */
function headersWithCsp(source: Headers, csp: string, nonce: string): Headers {
  const headers = new Headers(source);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", csp);
  return headers;
}

function requestWithCsp(request: NextRequest, csp: string, nonce: string): NextRequest {
  const headers = headersWithCsp(request.headers, csp, nonce);
  if (!request.cookies.get(i18nProxyConfig.cookieName ?? "i18next")?.value) {
    headers.delete("accept-language");
  }
  // A client cannot mark its own request as already rewritten: the library would skip its work
  // and return a bare `NextResponse.next()`, which does not forward the nonce.
  headers.delete(I18N_REWRITTEN_HEADER);
  return new NextRequest(request.url, {
    headers,
    method: request.method,
  });
}

/**
 * True for the second pass of the proxy over a request that the first pass rewrote.
 *
 * Next.js runs the proxy again for the URL a rewrite points to (seen in `next start`, not in
 * `next dev`). That request already holds the nonce and the policy of the first pass, as request
 * headers. A second pass that builds a new nonce replaces `x-nonce` with a value that the
 * `Content-Security-Policy` header of the response does not list, and the browser blocks the
 * layout's inline scripts (the colour-scheme script, so the page flashes white).
 *
 * The check needs the policy to list the nonce, so a stray `x-nonce` header cannot pass for a
 * first pass. `next-i18next` makes the same choice for its own work and returns
 * `NextResponse.next()` on this pass.
 */
function isI18nRewriteReentry(request: NextRequest): boolean {
  const nonce = request.headers.get("x-nonce");
  const policy = request.headers.get("Content-Security-Policy");
  if (!request.headers.has(I18N_REWRITTEN_HEADER) || nonce === null) {
    return false;
  }
  return policy?.includes(`'nonce-${nonce}'`) === true;
}

/**
 * Locale routing via next-i18next, with CSP and nonce on every response.
 */
export function proxy(request: NextRequest) {
  if (isI18nRewriteReentry(request)) {
    return NextResponse.next();
  }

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

  if (!isLocalizedPath(pathname)) {
    // A route outside `src/app/[lng]` passes through. `next-i18next` would rewrite it to
    // `/en/<path>` (404), or return a bare `NextResponse.next()` that does not forward `x-nonce`.
    // The layout would then render its inline scripts with no nonce, and the CSP would block
    // them (the dark-mode script, so the page flashes white).
    const response = NextResponse.next({
      request: { headers: headersWithCsp(request.headers, csp, nonce) },
    });
    return applySecurityHeaders(response, csp, reportOnlyCsp, reportUrl);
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
