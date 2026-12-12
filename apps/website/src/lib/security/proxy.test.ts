import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NextRequest } from "next/server";
import { config, proxy } from "../../proxy.js";

const WHITESPACE_RE = /\s+/u;
const CSP_NONCE_RE = /'nonce-[^']+'/u;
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

    assert.equal(policy.get("connect-src")?.includes("https://api.github.com"), true);
    assert.equal(policy.get("img-src")?.includes("https://icons.duckduckgo.com"), true);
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

  it("forwards the nonce and the policy on the request", async () => {
    const response = proxy(requestFor("/"));
    const csp = response.headers.get("Content-Security-Policy") ?? "";

    assert.match(csp, CSP_NONCE_RE);
    assert.equal(response.headers.get("X-Frame-Options"), null);
    assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
  });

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
