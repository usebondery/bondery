import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isHostOrSubdomain, isUrlOnDomain } from "#security/host-match.js";

describe("isHostOrSubdomain", () => {
  it("accepts the domain and its subdomains in any letter case", () => {
    for (const host of [
      "linkedin.com",
      "www.linkedin.com",
      "cz.linkedin.com",
      "WWW.LinkedIn.com",
    ]) {
      assert.equal(isHostOrSubdomain(host, "linkedin.com"), true, host);
    }
  });

  it("refuses a host that only contains the domain", () => {
    for (const host of ["linkedin.com.example.net", "notlinkedin.com", "linkedin.community", ""]) {
      assert.equal(isHostOrSubdomain(host, "linkedin.com"), false, host);
    }
  });
});

describe("isUrlOnDomain", () => {
  it("accepts an address with or without a scheme", () => {
    for (const value of [
      "https://www.linkedin.com/in/ada",
      "http://linkedin.com/in/ada",
      "linkedin.com/in/ada",
      "  www.linkedin.com/in/ada  ",
    ]) {
      assert.equal(isUrlOnDomain(value, "linkedin.com"), true, value);
    }
  });

  it("accepts any of several domains", () => {
    assert.equal(isUrlOnDomain("https://fb.com/ada", "facebook.com", "fb.com"), true);
  });

  it("refuses an address that names the domain anywhere else", () => {
    for (const value of [
      "https://linkedin.com.example.net/in/ada",
      "https://notlinkedin.com/in/ada",
      "https://example.net/linkedin.com/in/ada",
      "https://example.net/?next=https://linkedin.com/in/ada",
      "https://example.net/#linkedin.com/in/ada",
      "https://linkedin.com@example.net/in/ada",
      "https://ada@linkedin.com/in/ada",
    ]) {
      assert.equal(isUrlOnDomain(value, "linkedin.com"), false, value);
    }
  });

  it("refuses a value that is not a web address", () => {
    for (const value of [
      "",
      "ada",
      "linkedin:ada",
      "ftp://linkedin.com/in/ada",
      "see linkedin.com",
    ]) {
      assert.equal(isUrlOnDomain(value, "linkedin.com"), false, value);
    }
  });
});
