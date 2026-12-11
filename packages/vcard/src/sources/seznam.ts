import type { VCardSourceProfile } from "#sources/types.js";

/**
 * From `packages/tests/sample-data/seznam/contacts.vcf`.
 * A vCard 4.0 card with no PRODID and no quirk has no marker, so Seznam is never detected. The
 * user picks the tile. This profile documents the format and names the fixture for tests.
 */
const seznamProfile: VCardSourceProfile<"seznam"> = {
  fixture: "seznam/contacts.vcf",
  id: "seznam",
  prodIdPatterns: [],
  quirks: [],
  versions: ["4.0"],
};

export { seznamProfile };
