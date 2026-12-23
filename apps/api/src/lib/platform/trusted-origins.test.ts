import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  chromeExtensionOrigin,
  isAllowedRequestOrigin,
  resolveTrustedOrigins,
  withCorsHeaders,
} from "./trusted-origins.js";

describe("resolveTrustedOrigins", () => {
  it("includes webapp, website, expo scheme, and extra origins", () => {
    const origins = resolveTrustedOrigins({
      extraAllowedOrigins: "http://localhost:26634,http://192.168.1.10:26632",
      webappUrl: "http://localhost:26632/",
      websiteUrl: "http://localhost:26630",
    });

    assert.ok(origins.includes("http://localhost:26632"));
    assert.ok(origins.includes("http://localhost:26630"));
    assert.ok(origins.includes("bondery://"));
    assert.ok(origins.includes("http://localhost:26634"));
    assert.ok(origins.includes("http://192.168.1.10:26632"));
  });

  it("adds localhost port wildcards only in local dev mode", () => {
    const origins = resolveTrustedOrigins({
      allowLocalDevOrigins: true,
      webappUrl: "http://localhost:26632",
    });

    assert.ok(origins.includes("http://localhost:*"));
    assert.ok(origins.includes("http://127.0.0.1:*"));
    assert.ok(origins.includes("exp://"));
    assert.ok(origins.includes("exp+bondery://"));
  });

  it("does not trust Expo Dev Client origins in production allowlists", () => {
    const origins = resolveTrustedOrigins({
      webappUrl: "https://app.example.com",
    });

    assert.equal(origins.includes("exp://"), false);
    assert.equal(origins.includes("exp+bondery://"), false);
  });

  it("allows the pinned Chrome extension origin for token CORS", () => {
    const origins = resolveTrustedOrigins({
      chromeExtensionId: "lpcmokfekjjejnpobhbkgmjkodfhpmha",
      webappUrl: "https://app.example.com",
    });

    assert.ok(origins.includes("chrome-extension://lpcmokfekjjejnpobhbkgmjkodfhpmha"));
  });
});

describe("chromeExtensionOrigin", () => {
  it("rejects ids that are not a 32-character Chrome item id", () => {
    assert.equal(chromeExtensionOrigin("not-an-id"), undefined);
    assert.equal(chromeExtensionOrigin(""), undefined);
  });
});

describe("isAllowedRequestOrigin", () => {
  const devOrigins = resolveTrustedOrigins({
    allowLocalDevOrigins: true,
    webappUrl: "http://localhost:26632",
  });

  describe("wildcard patterns", () => {
    it("matches a leading, middle and trailing run", () => {
      const allowed = ["https://*.example.com", "https://app.*.example.org", "https://a*"];
      assert.equal(isAllowedRequestOrigin("https://eu.example.com", allowed), true);
      assert.equal(isAllowedRequestOrigin("https://app.eu.example.org", allowed), true);
      assert.equal(isAllowedRequestOrigin("https://app.example.com", allowed), true);
      assert.equal(isAllowedRequestOrigin("https://abc", allowed), true);
    });

    it("rejects an origin that misses the fixed start or end", () => {
      const allowed = ["https://*.example.com"];
      assert.equal(isAllowedRequestOrigin("http://eu.example.com", allowed), false);
      assert.equal(isAllowedRequestOrigin("https://eu.example.com.evil.test", allowed), false);
      assert.equal(isAllowedRequestOrigin("https://example.com", allowed), false);
    });

    it("keeps the fixed parts in order and does not let them overlap", () => {
      assert.equal(isAllowedRequestOrigin("https://b.a.example", ["https://a*b*example"]), false);
      assert.equal(isAllowedRequestOrigin("ab", ["ab*ab"]), false);
      assert.equal(isAllowedRequestOrigin("abab", ["ab*ab"]), true);
    });

    it("treats regular expression characters in a pattern as plain text", () => {
      const allowed = ["https://*.ex(a+m)ple.com"];
      assert.equal(isAllowedRequestOrigin("https://x.ex(a+m)ple.com", allowed), true);
      assert.equal(isAllowedRequestOrigin("https://x.exaample.com", allowed), false);
    });

    it("answers a long origin against many stars at once", () => {
      const pattern = `https://${"*.".repeat(12)}example.com`;
      const origin = `https://${"a.".repeat(5000)}evil.test`;
      const started = performance.now();
      assert.equal(isAllowedRequestOrigin(origin, [pattern]), false);
      assert.ok(performance.now() - started < 200, "the match must stay linear");
    });
  });

  it("allows Cursor-forwarded localhost ports in development", () => {
    assert.equal(isAllowedRequestOrigin("http://localhost:49171", devOrigins), true);
  });

  it("rejects unknown origins in production allowlist", () => {
    const prodOrigins = resolveTrustedOrigins({
      webappUrl: "https://app.example.com",
    });

    assert.equal(isAllowedRequestOrigin("http://localhost:49171", prodOrigins), false);
  });
});

describe("withCorsHeaders", () => {
  it("adds ACAO and credentials headers for allowed cross-origin auth responses", () => {
    const devOrigins = resolveTrustedOrigins({
      allowLocalDevOrigins: true,
      webappUrl: "http://localhost:26632",
    });
    const response = new Response(JSON.stringify({ url: "https://github.com" }), {
      headers: { "content-type": "application/json" },
      status: 200,
    });

    const corsResponse = withCorsHeaders(
      { headers: { origin: "http://localhost:62128" } },
      response,
      devOrigins,
    );

    assert.equal(corsResponse.headers.get("Access-Control-Allow-Origin"), "http://localhost:62128");
    assert.equal(corsResponse.headers.get("Access-Control-Allow-Credentials"), "true");
  });

  it("reflects the Chrome extension origin so PKCE token exchange can read a 200 body", () => {
    const origins = resolveTrustedOrigins({
      chromeExtensionId: "lpcmokfekjjejnpobhbkgmjkodfhpmha",
      webappUrl: "http://localhost:26632",
    });
    const response = new Response(JSON.stringify({ access_token: "x" }), {
      headers: { "content-type": "application/json" },
      status: 200,
    });

    const corsResponse = withCorsHeaders(
      { headers: { origin: "chrome-extension://lpcmokfekjjejnpobhbkgmjkodfhpmha" } },
      response,
      origins,
    );

    assert.equal(
      corsResponse.headers.get("Access-Control-Allow-Origin"),
      "chrome-extension://lpcmokfekjjejnpobhbkgmjkodfhpmha",
    );
  });
});
