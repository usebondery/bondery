import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  resolveCookieDomain,
  resolveCookiePrefix,
  resolveLastLoginMethodCookieName,
} from "#auth/resolve-cookie-domain.js";

const COOKIE_NAME_PATTERN = /^[a-z0-9-]+$/u;

describe("resolveCookieDomain", () => {
  it("returns parent domain for app subdomain", () => {
    assert.equal(resolveCookieDomain("https://app.usebondery.com"), "usebondery.com");
  });

  it("returns apex domain when hostname has two labels", () => {
    assert.equal(resolveCookieDomain("https://usebondery.com"), "usebondery.com");
  });

  it("returns undefined for localhost", () => {
    assert.equal(resolveCookieDomain("http://localhost:26632"), undefined);
  });

  it("returns undefined for IP hosts", () => {
    assert.equal(resolveCookieDomain("http://127.0.0.1:26632"), undefined);
  });

  it("returns undefined for empty input", () => {
    assert.equal(resolveCookieDomain(""), undefined);
    assert.equal(resolveCookieDomain(undefined), undefined);
  });
});

describe("resolveCookiePrefix", () => {
  it("keeps the default prefix for the apex deployment", () => {
    assert.equal(resolveCookiePrefix("https://app.usebondery.com"), undefined);
    assert.equal(resolveCookiePrefix("https://usebondery.com"), undefined);
  });

  it("gives a subdomain deployment its own prefix", () => {
    assert.equal(
      resolveCookiePrefix("https://app.beta.usebondery.com"),
      "better-auth-beta-usebondery-com",
    );
  });

  it("never gives production and beta the same prefix", () => {
    assert.notEqual(
      resolveCookiePrefix("https://app.usebondery.com") ?? "better-auth",
      resolveCookiePrefix("https://app.beta.usebondery.com"),
    );
  });

  it("keeps the default prefix for local hosts and bad input", () => {
    assert.equal(resolveCookiePrefix("http://localhost:26632"), undefined);
    assert.equal(resolveCookiePrefix("http://127.0.0.1:26632"), undefined);
    assert.equal(resolveCookiePrefix(undefined), undefined);
    assert.equal(resolveCookiePrefix("not a url"), undefined);
  });

  it("builds a prefix that is a valid cookie name", () => {
    assert.match(
      resolveCookiePrefix("https://app.staging-eu.example.co.uk") ?? "",
      COOKIE_NAME_PATTERN,
    );
  });
});

describe("resolveLastLoginMethodCookieName", () => {
  it("keeps the default name for the apex deployment", () => {
    assert.equal(
      resolveLastLoginMethodCookieName("https://app.usebondery.com"),
      "better-auth.last_used_login_method",
    );
  });

  it("gives a subdomain deployment its own name", () => {
    assert.equal(
      resolveLastLoginMethodCookieName("https://app.beta.usebondery.com"),
      "better-auth-beta-usebondery-com.last_used_login_method",
    );
  });

  it("keeps the default name for local hosts", () => {
    assert.equal(
      resolveLastLoginMethodCookieName("http://localhost:26632"),
      "better-auth.last_used_login_method",
    );
  });
});
