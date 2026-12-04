import type { VCardSourceProfile } from "#sources/types.js";

/**
 * From `packages/tests/sample-data/google/contacts.vcf`.
 * The export is vCard 2.1 with no PRODID and no encoding quirks.
 */
const googleProfile: VCardSourceProfile<"google"> = {
  fixture: "google/contacts.vcf",
  id: "google",
  prodIdPatterns: [],
  quirks: [],
  versions: ["2.1"],
};

export { googleProfile };
