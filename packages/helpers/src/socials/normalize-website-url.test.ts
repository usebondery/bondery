import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizeWebsiteUrl } from "#socials/normalize-website-url.js";

describe("normalizeWebsiteUrl", () => {
  it("adds https and keeps a normal address", () => {
    assert.equal(normalizeWebsiteUrl("example.com"), "https://example.com/");
    assert.equal(
      normalizeWebsiteUrl("http://www.example.co.uk/a?b=1"),
      "http://www.example.co.uk/a?b=1",
    );
  });

  it("returns an empty string for a cleared value", () => {
    assert.equal(normalizeWebsiteUrl("   "), "");
  });

  it("keeps punycode and long top-level labels", () => {
    assert.equal(normalizeWebsiteUrl("xn--bcher-kva.example"), "https://xn--bcher-kva.example/");
    assert.equal(normalizeWebsiteUrl("shop.xn--p1ai"), "https://shop.xn--p1ai/");
    assert.equal(normalizeWebsiteUrl("my.company"), "https://my.company/");
  });

  it("keeps a two-letter top-level label", () => {
    assert.equal(normalizeWebsiteUrl("seznam.cz"), "https://seznam.cz/");
  });

  it("rejects a host with no dot", () => {
    assert.equal(normalizeWebsiteUrl("web"), null);
    assert.equal(normalizeWebsiteUrl("localhost:3000"), null);
  });

  it("rejects a host with a trailing dot", () => {
    assert.equal(normalizeWebsiteUrl("web."), null);
    assert.equal(normalizeWebsiteUrl("https://example.com./path"), null);
  });

  it("rejects a host with an empty label", () => {
    assert.equal(normalizeWebsiteUrl(".com"), null);
    assert.equal(normalizeWebsiteUrl("a..com"), null);
  });

  it("rejects a top-level label shorter than two characters", () => {
    assert.equal(normalizeWebsiteUrl("site.x"), null);
    assert.equal(normalizeWebsiteUrl("a.b"), null);
  });

  it("keeps an IPv4 address whatever its last part", () => {
    assert.equal(normalizeWebsiteUrl("10.0.0.1"), "https://10.0.0.1/");
    assert.equal(normalizeWebsiteUrl("http://192.168.1.50:8080/x"), "http://192.168.1.50:8080/x");
  });

  it("rejects an IPv4 address with an octet above 255", () => {
    assert.equal(normalizeWebsiteUrl("999.1.1.1"), null);
  });

  it("rejects other schemes and unparseable text", () => {
    assert.equal(normalizeWebsiteUrl("ftp://example.com"), null);
    assert.equal(normalizeWebsiteUrl("not a url"), null);
  });
});
