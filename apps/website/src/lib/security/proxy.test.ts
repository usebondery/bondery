import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NextRequest } from "next/server";
import { config, proxy } from "../../proxy.js";

const WHITESPACE_RE = /\s+/u;
const CSP_NONCE_RE = /'nonce-[^']+'/u;
const CSP_NONCE_VALUE_RE = /'nonce-(?<nonce>[^']+)'/u;
const POLISH_HOME_RE = /\/pl\/?$/u;
const GERMAN_CONTACT_RE = /\/de\/kontakt/u;
const DOCS_RE = /\/docs/u;
const GERMAN_DOCS_RE = /\/de\/docs/u;
const ROOT_SLASH_RE = /\/$/u;
function requestFor(pathname: string, cookie?: string, acceptLanguage?: string): NextRequest {
  const headers = new Headers();
  if (cookie) {
    headers.set("cookie", cookie);
  }
  if (acceptLanguage) {
    headers.set("accept-language", acceptLanguage);
  }
  return new NextRequest(new URL(pathname, "https://www.example.test"), { headers });
}

function parsePolicy(policy: string): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const entry of policy.split(";")) {
    const trimmed = entry.trim();
    if (trimmed.length === 0) {
      continue;
    }
    const [name, ...sources] = trimmed.split(WHITESPACE_RE);
    if (name) {
      map.set(name, sources);
    }
  }
  return map;
}

/**
 * Next.js turns `NextResponse.next({ request: { headers } })` into `x-middleware-request-*`
 * response headers. The layout reads `x-nonce` from the request, so a response without it
 * renders inline scripts with no nonce and the CSP blocks them.
 */
function assertForwardsNonceAndPolicy(path: string, response: Response): void {
  const csp = response.headers.get("Content-Security-Policy") ?? "";
  const nonce = csp.match(CSP_NONCE_VALUE_RE)?.groups?.["nonce"];

  assert.ok(nonce, `${path}: the response CSP has no script nonce`);
  assert.equal(
    response.headers.get("x-middleware-request-x-nonce"),
    nonce,
    `${path}: the request does not carry the nonce of the response CSP`,
  );
  assert.equal(
    response.headers.get("x-middleware-request-content-security-policy"),
    csp,
    `${path}: the request does not carry the policy of the response`,
  );
  const overridden = (response.headers.get("x-middleware-override-headers") ?? "").split(",");
  assert.equal(
    overridden.includes("x-nonce"),
    true,
    `${path}: x-nonce is not in x-middleware-override-headers`,
  );
}

/** Every response, redirect or not, carries the enforced policy and the fixed security headers. */
function assertSecurityHeaders(path: string, response: Response): void {
  assert.match(
    response.headers.get("Content-Security-Policy") ?? "",
    CSP_NONCE_RE,
    `${path}: no enforced CSP with a nonce`,
  );
  assert.ok(
    response.headers.get("Content-Security-Policy-Report-Only"),
    `${path}: no report-only CSP`,
  );
  assert.equal(
    response.headers.get("X-Content-Type-Options"),
    "nosniff",
    `${path}: X-Content-Type-Options is not nosniff`,
  );
}

describe("website proxy", () => {
  it("exports the Next.js config matcher, not proxyConfig", async () => {
    const module = (await import("../../proxy.js")) as Record<string, unknown>;

    assert.equal(module["proxyConfig"], undefined, "proxyConfig is silently ignored by Next.js");
    assert.equal(Array.isArray(config.matcher), true);
  });

  it("sets a CSP with a script nonce and strict-dynamic", async () => {
    const response = proxy(requestFor("/"));
    const policy = parsePolicy(response.headers.get("Content-Security-Policy") ?? "");
    const scriptSrc = policy.get("script-src") ?? [];

    assert.equal(scriptSrc.includes("'unsafe-inline'"), false);
    assert.equal(scriptSrc.includes("'strict-dynamic'"), true);
    assert.equal(
      scriptSrc.some((source) => source.startsWith("'nonce-")),
      true,
    );
  });

  it("keeps the Mantine inline-style allowance", async () => {
    const response = proxy(requestFor("/"));
    const policy = parsePolicy(response.headers.get("Content-Security-Policy") ?? "");

    assert.deepEqual(policy.get("style-src"), ["'self'", "'unsafe-inline'"]);
  });

  it("keeps the GitHub API and Plausible connections the site needs", async () => {
    const response = proxy(requestFor("/"));
    const policy = parsePolicy(response.headers.get("Content-Security-Policy") ?? "");

    assert.equal(new Set(policy.get("connect-src")).has("https://api.github.com"), true);
    assert.equal(new Set(policy.get("img-src")).has("https://icons.duckduckgo.com"), true);
  });

  it("never allows a wildcard source", async () => {
    const response = proxy(requestFor("/"));

    assert.equal((response.headers.get("Content-Security-Policy") ?? "").includes("*"), false);
  });

  it("keeps require-trusted-types-for out of the enforced policy", async () => {
    const response = proxy(requestFor("/"));
    const enforced = parsePolicy(response.headers.get("Content-Security-Policy") ?? "");

    assert.equal(enforced.has("require-trusted-types-for"), false);
  });

  it("reports Trusted Types violations in the report-only policy", async () => {
    const response = proxy(requestFor("/"));
    const reportOnly = response.headers.get("Content-Security-Policy-Report-Only");

    assert.ok(reportOnly, "expected a report-only policy");
    const policy = parsePolicy(reportOnly);

    assert.deepEqual(policy.get("require-trusted-types-for"), ["'script'"]);
    assert.deepEqual(policy.get("trusted-types"), ["nextjs"]);
    assert.deepEqual(policy.get("base-uri"), ["'none'"]);
  });

  it("sets the CSP response headers", async () => {
    const response = proxy(requestFor("/"));
    const csp = response.headers.get("Content-Security-Policy") ?? "";

    assert.match(csp, CSP_NONCE_RE);
    assert.equal(response.headers.get("X-Frame-Options"), null);
    assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
  });
});

describe("website proxy locale redirects", () => {
  it("redirects unprefixed / to /pl when the i18next cookie is pl", () => {
    const response = proxy(requestFor("/", "i18next=pl"));
    assert.ok(response.status >= 300 && response.status < 400);
    const location = response.headers.get("location") ?? "";
    assert.match(location, POLISH_HOME_RE);
    assert.ok(response.headers.get("Content-Security-Policy"));
  });

  it("redirects unprefixed /contact to /de/kontakt when the i18next cookie is de", () => {
    const response = proxy(requestFor("/contact", "i18next=de"));
    const location = response.headers.get("location") ?? "";
    assert.match(location, GERMAN_CONTACT_RE);
  });

  it("does not redirect /docs to a locale prefix when the i18next cookie is de", () => {
    const response = proxy(requestFor("/docs", "i18next=de"));
    assert.equal(response.status, 200);
    const location = response.headers.get("location");
    assert.equal(location, null);
  });

  it("redirects /de/docs to /docs", () => {
    const response = proxy(requestFor("/de/docs"));
    assert.ok(response.status >= 300 && response.status < 400);
    const location = response.headers.get("location") ?? "";
    assert.match(location, DOCS_RE);
    assert.doesNotMatch(location, GERMAN_DOCS_RE);
  });

  it("redirects /en to /", () => {
    const response = proxy(requestFor("/en"));
    assert.ok(response.status >= 300 && response.status < 400);
    const location = response.headers.get("location") ?? "";
    assert.match(location, ROOT_SLASH_RE);
  });

  it("keeps / as English when Accept-Language is de and there is no cookie", () => {
    const response = proxy(requestFor("/", undefined, "de"));
    assert.equal(response.status, 200);
    const location = response.headers.get("location");
    assert.equal(location, null);
  });
});

describe("a path under [lng], which next-i18next handles", () => {
  for (const path of ["/", "/contact", "/cs", "/cs/kontakt", "/contact/opengraph-image"]) {
    it(`${path}: forwards the nonce and the policy on the request`, () => {
      const response = proxy(requestFor(path));

      assert.equal(response.status, 200);
      assertForwardsNonceAndPolicy(path, response);
      assertSecurityHeaders(path, response);
      assert.ok(
        response.headers.get("x-middleware-request-x-i18next-current-language"),
        `${path}: the library did not handle this path`,
      );
    });
  }

  for (const [path, target] of [
    ["/de/contact", "/de/kontakt"],
    ["/en/contact", "/contact"],
    ["/de/docs/x", "/docs/x"],
  ] as const) {
    it(`${path}: redirects to ${target} with the security headers`, () => {
      const response = proxy(requestFor(path));

      assert.ok(response.status >= 300 && response.status < 400, `${path}: not a redirect`);
      assert.equal(new URL(response.headers.get("location") ?? "").pathname, target);
      assertSecurityHeaders(path, response);
    });
  }
});

/**
 * Next.js writes the `og:image` URL of a page under `[lng]` with the `lng` param filled and the
 * internal folder name kept: `/en/contact/opengraph-image-395rii`, `/cs/opengraph-image-k36u8f`.
 * A crawler requests that URL as written, so it must answer 200 with no redirect and no rewrite.
 * Before, `/en/...` redirected (307) to the unprefixed path and `/cs/contact/...` relied on the
 * library accepting the untranslated slug.
 */
describe("the image route of a page under [lng], at the URL Next.js emits in og:image", () => {
  for (const path of [
    "/en/opengraph-image-k36u8f",
    "/cs/opengraph-image-k36u8f",
    "/en/contact/opengraph-image-395rii",
    "/cs/contact/opengraph-image-395rii",
    "/el/contact/opengraph-image-395rii",
    "/en/twitter-image-k36u8f",
    "/en/contact/opengraph-image",
  ]) {
    it(`${path}: passes through with the nonce and the policy and no redirect`, () => {
      const response = proxy(requestFor(path));

      assert.equal(response.status, 200);
      assert.equal(response.headers.get("x-middleware-next"), "1", `${path}: not a pass-through`);
      assert.equal(response.headers.has("x-middleware-rewrite"), false, `${path}: rewritten`);
      assert.equal(response.headers.has("location"), false, `${path}: redirected`);
      assert.equal(
        response.headers.has("x-middleware-request-x-i18next-current-language"),
        false,
        `${path}: the library handled this path`,
      );
      assertForwardsNonceAndPolicy(path, response);
      assertSecurityHeaders(path, response);
    });
  }

  it("keeps the query string, which holds the content hash of the image", () => {
    const response = proxy(requestFor("/en/contact/opengraph-image-395rii?a8acfebf51da750f"));

    assert.equal(response.headers.has("location"), false);
    assert.equal(response.headers.get("x-middleware-next"), "1");
  });

  it("still redirects the page itself: /en/contact goes to /contact", () => {
    const response = proxy(requestFor("/en/contact"));

    assert.equal(new URL(response.headers.get("location") ?? "").pathname, "/contact");
  });

  it("leaves a route that only looks like a locale alone", () => {
    // `it-jobs` is a route, not a locale: nothing here is a localized image route.
    const response = proxy(requestFor("/it-jobs/opengraph-image-abc123"));

    assert.equal(response.headers.get("x-middleware-next"), "1");
    assert.equal(response.headers.has("x-middleware-rewrite"), false);
  });
});

/**
 * Next.js runs the proxy a second time for the URL that a rewrite points to (`next start`, not
 * `next dev`): `/` is rewritten to `/en`, and `/cs/kontakt` to `/cs/contact`. The second request
 * carries the headers that the first pass set. A second pass that makes a new nonce leaves
 * `x-nonce` out of step with the policy, and the browser blocks the inline colour-scheme script.
 */
describe("the second pass over a request that next-i18next rewrote", () => {
  /** What Next.js hands the proxy for the rewrite target: the request plus the first pass overrides. */
  function reentryRequest(first: Response, original: string): NextRequest {
    const target = new URL(first.headers.get("x-middleware-rewrite") ?? "");
    const headers = new Headers();
    for (const name of (first.headers.get("x-middleware-override-headers") ?? "").split(",")) {
      const value = first.headers.get(`x-middleware-request-${name}`);
      if (value !== null) {
        headers.set(name, value);
      }
    }
    assert.ok(
      headers.has("x-i18next-rewritten"),
      `${original}: the library did not mark the rewrite`,
    );
    return new NextRequest(target, { headers });
  }

  for (const path of ["/", "/contact", "/cs/kontakt", "/de/kontakt"]) {
    it(`${path}: keeps the nonce and the policy of the first pass`, () => {
      const first = proxy(requestFor(path));
      assert.ok(first.headers.has("x-middleware-rewrite"), `${path}: not rewritten`);
      const firstNonce = first.headers.get("x-middleware-request-x-nonce");

      const second = proxy(reentryRequest(first, path));

      assert.equal(second.status, 200);
      assert.equal(second.headers.get("x-middleware-next"), "1");
      assert.equal(
        second.headers.has("x-middleware-request-x-nonce"),
        false,
        `${path}: the second pass replaced the request nonce ${firstNonce}`,
      );
      assert.equal(
        second.headers.has("x-middleware-request-content-security-policy"),
        false,
        `${path}: the second pass replaced the request policy`,
      );
      assert.equal(
        second.headers.has("Content-Security-Policy"),
        false,
        `${path}: the second pass set a policy with a new nonce on the response`,
      );
    });
  }

  it("treats a request with the marker but no matching nonce as a first pass", () => {
    const forged = new NextRequest(new URL("/contact", "https://www.example.test"), {
      headers: { "x-i18next-rewritten": "1", "x-nonce": "guess" },
    });
    const response = proxy(forged);

    assertSecurityHeaders("/contact (forged)", response);
    const nonce = response.headers.get("x-middleware-request-x-nonce");
    assert.ok(nonce);
    assert.notEqual(nonce, "guess");
  });
});

describe("a path outside [lng], which passes through untouched", () => {
  for (const path of [
    "/og/docs/apps/mcp/image.webp",
    "/docs/x",
    "/blog/updates",
    "/privacy",
    "/sitemap.xml",
    "/opengraph-image",
    "/oauth/consent",
    "/brand-new-route",
  ]) {
    it(`${path}: forwards the nonce and the policy and is not rewritten`, () => {
      const response = proxy(requestFor(path));

      assert.equal(response.status, 200);
      assert.equal(response.headers.get("x-middleware-next"), "1", `${path}: not a pass-through`);
      assert.equal(response.headers.has("x-middleware-rewrite"), false, `${path}: rewritten`);
      assert.equal(response.headers.has("location"), false, `${path}: redirected`);
      assert.equal(
        response.headers.has("x-middleware-request-x-i18next-current-language"),
        false,
        `${path}: the library handled this path`,
      );
      assertForwardsNonceAndPolicy(path, response);
      assertSecurityHeaders(path, response);
    });
  }
});
