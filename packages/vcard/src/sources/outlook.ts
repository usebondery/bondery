import type { VCardSourceProfile } from "#sources/types.js";

/**
 * From `packages/tests/sample-data/outlook/contacts.vcf`.
 * Classic Outlook writes vCard 2.1 with no PRODID. Its marks are the charset parameter and the
 * `X-MS-` properties.
 */
const outlookProfile: VCardSourceProfile<"outlook"> = {
  fixture: "outlook/contacts.vcf",
  id: "outlook",
  prodIdPatterns: [],
  quirks: ["charset-parameter", "ms-outlook-properties"],
  versions: ["2.1"],
};

export { outlookProfile };
