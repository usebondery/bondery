/**
 * Source detection reads PRODID, VERSION, and syntax quirks from parsed cards.
 * It never uses the tile the user clicked.
 */
import assert from "node:assert/strict";
import { access } from "node:fs/promises";
import path from "node:path";
import { describe, it } from "node:test";
import { VCARD_SOURCE_IDS } from "@bondery/schemas";
import { detectVCardSource, parseVCards, VCARD_SOURCE_PROFILES } from "@bondery/vcard";
import { setGeocoderForTests } from "../../lib/integrations/mapy.js";
import { parseVCardUploadResult } from "../../routes/import/vcard/parser.js";
import { loadFixtureText, loadUpload, SAMPLE_DATA_DIR } from "./fixtures.js";
import { createOfflineGeocoder } from "./geocoder.js";

const UNKNOWN_CARD = `BEGIN:VCARD
VERSION:3.0
FN:Ada Lovelace
N:Lovelace;Ada;;;
END:VCARD
`;

describe("detectVCardSource", () => {
  it("detects each fixture as its own source", async () => {
    for (const profile of Object.values(VCARD_SOURCE_PROFILES)) {
      const text = await loadFixtureText(profile.fixture);
      const result = detectVCardSource(parseVCards(text));
      assert.equal(result.source, profile.id, profile.fixture);
    }
  });

  it("returns null for a mix of two fixtures", async () => {
    const google = parseVCards(await loadFixtureText("google/contacts.vcf"));
    const samsung = parseVCards(
      vcardContaining(await loadFixtureText("samsung/contacts.vcf"), "X-SAMSUNGADR"),
    );
    const result = detectVCardSource([...google, ...samsung]);
    assert.equal(result.source, null);
  });

  it("returns null when a card has no PRODID and no quirks", () => {
    const result = detectVCardSource(parseVCards(UNKNOWN_CARD));
    assert.equal(result.source, null);
  });

  it("has a fixture file for every profile", async () => {
    const profiles = Object.values(VCARD_SOURCE_PROFILES);
    await Promise.all(
      profiles.map((profile) => access(path.join(SAMPLE_DATA_DIR, profile.fixture))),
    );
    assert.equal(profiles.length, Object.keys(VCARD_SOURCE_PROFILES).length);
  });

  it("covers every source id except other and nextcloud", () => {
    const profileIds = new Set(Object.keys(VCARD_SOURCE_PROFILES));
    const expected = new Set(VCARD_SOURCE_IDS.filter((id) => id !== "other" && id !== "nextcloud"));
    assert.deepEqual(profileIds, expected);
  });
});

describe("parseVCardUploadResult detection", () => {
  it("detects a Google fixture as google", async () => {
    setGeocoderForTests(createOfflineGeocoder());
    const result = await parseVCardUploadResult([await loadUpload("google/contacts.vcf")]);
    assert.equal(result.detectedSource, "google");
    setGeocoderForTests(null);
  });

  it("returns null when Samsung and Google files are parsed together", async () => {
    setGeocoderForTests(createOfflineGeocoder());
    const samsungCard = vcardContaining(
      await loadFixtureText("samsung/contacts.vcf"),
      "X-SAMSUNGADR",
    );
    const result = await parseVCardUploadResult([
      { content: Buffer.from(samsungCard), fileName: "samsung.vcf" },
      await loadUpload("google/contacts.vcf"),
    ]);
    assert.equal(result.detectedSource, null);
    setGeocoderForTests(null);
  });
});

/** One vCard block that contains `token`, so a mix test is one card per source. */
function vcardContaining(text: string, token: string): string {
  const tokenAt = text.indexOf(token);
  if (tokenAt === -1) {
    throw new Error(`fixture has no ${token}`);
  }
  const start = text.lastIndexOf("BEGIN:VCARD", tokenAt);
  const end = text.indexOf("END:VCARD", tokenAt);
  if (start === -1 || end === -1) {
    throw new Error(`fixture has no vCard around ${token}`);
  }
  return `${text.slice(start, end)}END:VCARD\n`;
}
