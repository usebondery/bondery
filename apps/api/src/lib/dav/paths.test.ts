import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CARDDAV_LIMITS } from "@bondery/schemas";
import { deriveClientFamily } from "./client-family.js";
import {
  addressBookHref,
  cardHref,
  homeHref,
  hrefOfResource,
  pathnameOfHref,
  principalHref,
  resolveDavResource,
} from "./paths.js";

const USER = "019a0000-0000-7000-8000-000000000001";
const OTHER = "019a0000-0000-7000-8000-000000000002";

describe("resolveDavResource", () => {
  it("refuses a card name longer than the cap and keeps one at the cap", () => {
    const atCap = `${"a".repeat(CARDDAV_LIMITS.cardNameMaxLength - ".vcf".length)}.vcf`;
    const overCap = `a${atCap}`;
    assert.deepEqual(resolveDavResource(cardHref(USER, atCap), USER), {
      kind: "card",
      name: atCap,
    });
    assert.equal(resolveDavResource(cardHref(USER, overCap), USER), null);
  });

  it("maps each resource of the tree", () => {
    assert.deepEqual(resolveDavResource("/dav/", USER), { kind: "root" });
    assert.deepEqual(resolveDavResource("/dav", USER), { kind: "root" });
    assert.deepEqual(resolveDavResource(principalHref(USER), USER), { kind: "principal" });
    assert.deepEqual(resolveDavResource(homeHref(USER), USER), { kind: "home" });
    assert.deepEqual(resolveDavResource(addressBookHref(USER), USER), { kind: "addressbook" });
    assert.deepEqual(resolveDavResource(cardHref(USER, "a b.vcf"), USER), {
      kind: "card",
      name: "a b.vcf",
    });
  });

  it("accepts collections without the trailing slash", () => {
    assert.deepEqual(resolveDavResource(`/dav/principals/${USER}`, USER), { kind: "principal" });
    assert.deepEqual(resolveDavResource(`/dav/addressbooks/${USER}/bondery`, USER), {
      kind: "addressbook",
    });
  });

  it("returns null for another user and for paths that are not resources", () => {
    for (const path of [
      principalHref(OTHER),
      homeHref(OTHER),
      cardHref(OTHER, "a.vcf"),
      "/dav/other/",
      `/dav/principals/${USER}/x/`,
      `/dav/addressbooks/${USER}/book/`,
      `/dav/addressbooks/${USER}/bondery/a.txt`,
      `/dav/addressbooks/${USER}/bondery/.vcf`,
      `/dav/addressbooks/${USER}/bondery/a.vcf/`,
      `/dav/addressbooks/${USER}/bondery/a%2Fb.vcf`,
      `/dav/addressbooks/${USER}/bondery/%ZZ.vcf`,
      `/dav/addressbooks/${USER}//bondery/`,
      "/davx/",
      "/other",
    ]) {
      assert.equal(resolveDavResource(path, USER), null, path);
    }
  });

  it("round-trips hrefs through hrefOfResource", () => {
    const card = resolveDavResource(cardHref(USER, "é ü.vcf"), USER);
    assert.ok(card);
    assert.equal(hrefOfResource(card, USER), cardHref(USER, "é ü.vcf"));
  });
});

describe("pathnameOfHref", () => {
  it("reads absolute URLs and bare paths", () => {
    assert.equal(pathnameOfHref("https://host.test/dav/a.vcf"), "/dav/a.vcf");
    assert.equal(pathnameOfHref("/dav/a%20b.vcf"), "/dav/a%20b.vcf");
  });
});

describe("deriveClientFamily", () => {
  it("names the clients of the matrix", () => {
    assert.equal(deriveClientFamily("iOS/17.4 (21E219) dataaccessd/1.0"), "dataaccessd");
    assert.equal(
      deriveClientFamily("Mac_OS_X/14.4 (23E214) AddressBookCore/2222"),
      "AddressBookCore",
    );
    assert.equal(deriveClientFamily("DAVx5/4.4.2 (dav4jvm; okhttp/4.12)"), "DAVx5");
    assert.equal(deriveClientFamily("Mozilla/5.0 Thunderbird/115.9"), "Thunderbird");
    assert.equal(deriveClientFamily("curl/8"), "other");
    assert.equal(deriveClientFamily(undefined), "other");
  });
});
