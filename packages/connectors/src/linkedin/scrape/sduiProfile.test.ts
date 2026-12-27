import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  displayNameFromLinkedInHandle,
  looksLikeLinkedInVanityHandle,
  parseFsdProfileUrnFromComponentKey,
} from "#linkedin/scrape/sduiProfile.js";

describe("parseFsdProfileUrnFromComponentKey", () => {
  it("reads the ACo id before an SDUI section suffix", () => {
    assert.equal(
      parseFsdProfileUrnFromComponentKey(
        "profile-component-refACoAAAZsyntheticFixtureId00exampleTopcard",
      ),
      "urn:li:fsd_profile:ACoAAAZsyntheticFixtureId00example",
    );
  });

  it("reads an embedded fsd_profile URN", () => {
    assert.equal(
      parseFsdProfileUrnFromComponentKey(
        "entity-urn:li:fsd_profile:ACoAAAZsyntheticFixtureId00example",
      ),
      "urn:li:fsd_profile:ACoAAAZsyntheticFixtureId00example",
    );
  });

  it("reads a bare ACo token when there is no section suffix", () => {
    assert.equal(
      parseFsdProfileUrnFromComponentKey("ACoAAAZsyntheticFixtureId00example"),
      "urn:li:fsd_profile:ACoAAAZsyntheticFixtureId00example",
    );
  });

  it("returns null for empty or unrelated keys", () => {
    assert.equal(parseFsdProfileUrnFromComponentKey(null), null);
    assert.equal(parseFsdProfileUrnFromComponentKey(""), null);
    assert.equal(parseFsdProfileUrnFromComponentKey("TopcardOnly"), null);
  });
});

describe("looksLikeLinkedInVanityHandle", () => {
  it("treats the profile URL slug as a handle, not a name", () => {
    assert.equal(
      looksLikeLinkedInVanityHandle("odalys-vrbová-3c9e41a7", "odalys-vrbová-3c9e41a7"),
      true,
    );
  });

  it("does not flag a real display name", () => {
    assert.equal(looksLikeLinkedInVanityHandle("Odalys Vrbová", "odalys-vrbová-3c9e41a7"), false);
  });

  it("does not flag hyphenated given names", () => {
    assert.equal(looksLikeLinkedInVanityHandle("Jean-Pierre"), false);
  });
});

describe("displayNameFromLinkedInHandle", () => {
  it("splits a unicode vanity slug and drops the LinkedIn hash", () => {
    assert.deepEqual(displayNameFromLinkedInHandle("odalys-vrbová-3c9e41a7"), {
      firstName: "Odalys",
      lastName: "Vrbová",
    });
  });

  it("returns null for a single-token custom vanity", () => {
    assert.equal(displayNameFromLinkedInHandle("odalysvrbova"), null);
  });
});
