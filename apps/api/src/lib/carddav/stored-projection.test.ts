import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BoundaryDataError } from "@bondery/helpers/boundary";
import { type CardDavPersonInput, projectCard } from "@bondery/vcard";
import { parseStoredProjection } from "./stored-projection.js";

const PERSON: CardDavPersonInput = {
  addresses: [
    {
      city: "London",
      country: "UK",
      label: null,
      line1: "1 Main St",
      line2: null,
      postalCode: null,
      state: null,
      type: "home",
    },
  ],
  emails: [{ preferred: true, sortOrder: 0, type: "personal", value: "ada@example.com" }],
  firstName: "Ada",
  headline: "Analyst",
  id: "person-1",
  importantDates: [
    { date: "1815-12-10", note: null, type: "birthday" },
    { date: "2020-05-01", note: "Wedding", type: "anniversary" },
  ],
  lastName: "Lovelace",
  middleName: null,
  phones: [{ preferred: true, prefix: "+44", sortOrder: 0, type: "mobile", value: "7700900000" }],
  photoVersion: null,
  socials: [
    { handle: "ada", platform: "linkedin" },
    { handle: "+447700900000", platform: "whatsapp" },
    { handle: "ada.example", platform: "website" },
  ],
  tags: [{ label: "Friends" }],
  timezone: "Europe/London",
};

/** What the `jsonb` column gives back. */
const stored = () => JSON.parse(JSON.stringify(projectCard(PERSON))) as Record<string, unknown>;

describe("parseStoredProjection", () => {
  it("gives back what the card writer stored", () => {
    assert.deepEqual(parseStoredProjection(stored()), stored());
  });

  it("reads a version from before the newest fields", () => {
    const { categories: _categories, language: _language, timezone: _timezone, ...old } = stored();
    const projection = parseStoredProjection(old);
    assert.deepEqual(
      [projection.categories, projection.language, projection.timezone],
      [[], null, null],
    );
  });

  it("refuses a version of another shape", () => {
    for (const bad of [null, {}, { ...stored(), phones: null }, { ...stored(), name: "Ada" }]) {
      assert.throws(() => parseStoredProjection(bad), BoundaryDataError);
    }
  });
});
