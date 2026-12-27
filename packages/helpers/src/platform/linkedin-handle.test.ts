import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  getLinkedInUsernameFromPathname,
  linkedInHandlesMatch,
  linkedInProfileUrl,
  normalizeLinkedInVanityHandle,
} from "#platform/linkedin-handle.js";

describe("normalizeLinkedInVanityHandle", () => {
  it("decodes a percent-encoded slug and NFC-normalises it", () => {
    assert.equal(
      normalizeLinkedInVanityHandle("odalys-vrbov%C3%A1-3c9e41a7"),
      "odalys-vrbová-3c9e41a7",
    );
  });

  it("extracts the vanity from a full profile URL", () => {
    assert.equal(
      normalizeLinkedInVanityHandle("https://www.linkedin.com/in/odalys-vrbová-3c9e41a7/"),
      "odalys-vrbová-3c9e41a7",
    );
  });

  it("treats NFC and NFD unicode as the same handle", () => {
    const nfc = "odalys-vrbová-3c9e41a7";
    const nfd = nfc.normalize("NFD");
    assert.notEqual(nfc, nfd);
    assert.equal(normalizeLinkedInVanityHandle(nfd), nfc.normalize("NFC"));
  });
});

describe("linkedInHandlesMatch", () => {
  it("matches an encoded stored handle to a live pathname slug", () => {
    assert.equal(
      linkedInHandlesMatch("odalys-vrbov%C3%A1-3c9e41a7", "odalys-vrbová-3c9e41a7"),
      true,
    );
  });

  it("matches NFC against NFD", () => {
    const nfc = "odalys-vrbová-3c9e41a7";
    assert.equal(linkedInHandlesMatch(nfc, nfc.normalize("NFD")), true);
  });
});

describe("getLinkedInUsernameFromPathname", () => {
  it("reads a clean /in/{handle}/ path", () => {
    assert.equal(
      getLinkedInUsernameFromPathname("/in/odalys-vrbová-3c9e41a7/"),
      "odalys-vrbová-3c9e41a7",
    );
  });

  it("reads extra path segments after the vanity", () => {
    assert.equal(
      getLinkedInUsernameFromPathname("/in/ada-lovelace/overlay/contact-info/"),
      "ada-lovelace",
    );
  });

  it("returns null when the path is not a profile", () => {
    assert.equal(getLinkedInUsernameFromPathname("/feed/"), null);
  });
});

describe("linkedInProfileUrl", () => {
  it("encodes a unicode vanity for tabs.create", () => {
    assert.equal(
      linkedInProfileUrl("odalys-vrbová-3c9e41a7"),
      "https://www.linkedin.com/in/odalys-vrbov%C3%A1-3c9e41a7/",
    );
  });
});
