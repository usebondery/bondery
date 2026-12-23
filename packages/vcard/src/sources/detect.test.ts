import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { describe, it } from "node:test";
import type { VCardSourceId } from "@bondery/schemas";
import { FIXTURES_DIR } from "@bondery/test-fixtures/fixtures";
import { parseVCards } from "#parse.js";
import { loadFixtureCards } from "#sample-files.fixtures.js";
import { detectVCardSource } from "#sources/detect.js";
import {
  UNDETECTABLE_VCARD_SOURCE_IDS,
  UNDETECTED_VCARD_SOURCE_PROFILES,
  VCARD_SOURCE_PROFILES,
} from "#sources/profiles.js";

const VCF_RE = /\.vcf$/iu;
const BACKSLASH_RE = /\\/gu;

function compareText(left: string, right: string): number {
  return left.localeCompare(right);
}

/** What the detector must say about every committed vCard fixture. Seznam is never detected. */
const EXPECTED_DETECTION: Record<string, VCardSourceId | null> = {
  "google/contacts.vcf": "google",
  "iphone/iphone.vcf": "apple",
  "outlook/contacts.vcf": "outlook",
  "proton/contacts.vcf": "proton",
  "samsung/contacts.vcf": "samsung",
  "seznam/contacts.vcf": null,
};

async function listVcardFixtures(): Promise<string[]> {
  const entries = await readdir(FIXTURES_DIR, { recursive: true });
  return entries
    .map((entry) => entry.replace(BACKSLASH_RE, "/"))
    .filter((entry) => VCF_RE.test(entry))
    .sort(compareText);
}

describe("detectVCardSource over the committed fixtures", () => {
  it("has an expectation for every committed vCard fixture", async () => {
    assert.deepEqual(await listVcardFixtures(), Object.keys(EXPECTED_DETECTION).sort(compareText));
  });

  for (const [fixture, expected] of Object.entries(EXPECTED_DETECTION)) {
    it(`${fixture} detects as ${expected ?? "null"}`, async () => {
      const result = detectVCardSource(await loadFixtureCards(fixture));
      assert.equal(result.source, expected);
    });
  }
});

describe("detectVCardSource known edge", () => {
  it("does not detect a Google-style 2.1 card whose only mark is CHARSET=UTF-8", () => {
    // `charset-parameter` is not in the Google profile, so the card scores 0 for Google (VERSION
    // +2, extra quirk -2). Samsung and Outlook both score 2 and tie, so the result is null.
    // If this test fails, detection changed: update the README "Detection policy" section too.
    const parsed = parseVCards(
      [
        "BEGIN:VCARD",
        "VERSION:2.1",
        "N;CHARSET=UTF-8:Novak;Jan;;;",
        "FN;CHARSET=UTF-8:Jan Novak",
        "TEL;CELL:+420555000111",
        "END:VCARD",
        "",
      ].join("\r\n"),
    );

    assert.equal(detectVCardSource(parsed).source, null);
  });
});

describe("source profiles", () => {
  it("keep one detection profile for each detectable source and none for the others", () => {
    const undetectable = new Set<string>(UNDETECTABLE_VCARD_SOURCE_IDS);
    const profileIds = Object.keys(VCARD_SOURCE_PROFILES).sort(compareText);

    assert.deepEqual(profileIds, ["apple", "google", "outlook", "proton", "samsung"]);
    for (const id of profileIds) {
      assert.equal(undetectable.has(id), false, id);
    }
  });

  it("list the fixture of every profile in the expectation table", () => {
    const fixtures = [
      ...Object.values(VCARD_SOURCE_PROFILES),
      ...Object.values(UNDETECTED_VCARD_SOURCE_PROFILES),
    ].map((profile) => profile.fixture);

    for (const fixture of fixtures) {
      assert.ok(fixture in EXPECTED_DETECTION, fixture);
    }
  });

  it("detect each detectable profile as its own id and each undetected one as null", async () => {
    for (const profile of Object.values(VCARD_SOURCE_PROFILES)) {
      const result = detectVCardSource(await loadFixtureCards(profile.fixture));
      assert.equal(result.source, profile.id, profile.fixture);
    }
    for (const profile of Object.values(UNDETECTED_VCARD_SOURCE_PROFILES)) {
      const result = detectVCardSource(await loadFixtureCards(profile.fixture));
      assert.equal(result.source, null, profile.fixture);
    }
  });
});
