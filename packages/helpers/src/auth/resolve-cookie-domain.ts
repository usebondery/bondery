const NON_COOKIE_NAME_CHARS_RE = /[^a-z0-9]+/gu;
const EDGE_DASHES_RE = /^-+|-+$/gu;

/** Better Auth's own default, kept for the apex deployment so existing sessions stay valid. */
const DEFAULT_COOKIE_PREFIX = "better-auth";

const PATTERN_5E5C647B312C_RE = /^\d{1,3}(?<group1>\.\d{1,3}){3}$/u;

function isIpHostname(hostname: string): boolean {
  if (hostname.includes(":")) {
    return true;
  }

  return PATTERN_5E5C647B312C_RE.test(hostname);
}

/**
 * Resolves the parent domain for Better Auth `crossSubDomainCookies` from a
 * public webapp URL (e.g. `https://app.usebondery.com` → `usebondery.com`).
 *
 * Returns `undefined` for localhost, IP hosts, and invalid input so cookies
 * stay host-only in local development.
 */
export function resolveCookieDomain(webappUrl: string | undefined): string | undefined {
  if (!webappUrl?.trim()) {
    return undefined;
  }

  let hostname: string;
  try {
    hostname = new URL(webappUrl.trim()).hostname.toLowerCase();
  } catch {
    return undefined;
  }

  if (!hostname || hostname === "localhost" || isIpHostname(hostname)) {
    return undefined;
  }

  const parts = hostname.split(".");
  if (parts.length < 2) {
    return undefined;
  }

  if (parts.length === 2) {
    return hostname;
  }

  return parts.slice(1).join(".");
}

/**
 * Picks the Better Auth cookie prefix so two deployments on one registrable domain never share a
 * cookie name.
 *
 * A cookie set on `usebondery.com` is also sent to `api.beta.usebondery.com`. When both
 * deployments name their session cookie `better-auth.session_token`, the browser sends two with
 * one name and the API reads whichever it meets first, so a valid session looks missing.
 *
 * The apex deployment keeps the default prefix. A deployment whose cookie domain is a subdomain
 * gets a prefix made from that domain, which no other deployment shares. Local hosts keep the
 * default, because their cookies are host-only.
 *
 * @returns The prefix, or `undefined` for Better Auth's default.
 */
export function resolveCookiePrefix(webappUrl: string | undefined): string | undefined {
  const domain = resolveCookieDomain(webappUrl);
  if (!domain || domain.split(".").length <= 2) {
    return undefined;
  }

  const slug = domain.replace(NON_COOKIE_NAME_CHARS_RE, "-").replace(EDGE_DASHES_RE, "");
  return `${DEFAULT_COOKIE_PREFIX}-${slug}`;
}

/**
 * The name of the cookie that remembers how the user last signed in, scoped like the session
 * cookie: the apex deployment keeps `better-auth.last_used_login_method`, a subdomain deployment
 * gets its own. Without that, production and beta overwrite each other's value and the login
 * page highlights a method the user did not use on that deployment.
 */
export function resolveLastLoginMethodCookieName(webappUrl: string | undefined): string {
  return `${resolveCookiePrefix(webappUrl) ?? DEFAULT_COOKIE_PREFIX}.last_used_login_method`;
}
