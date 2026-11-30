import type { VCardSourceProfile } from "#sources/types.js";

/** From `packages/tests/sample-data/samsung/contacts.vcf`. */
const samsungProfile: VCardSourceProfile = {
  fixture: "samsung/contacts.vcf",
  id: "samsung",
  prodIdPatterns: [],
  quirks: ["quoted-printable", "inline-base64-photo", "samsung-adr"],
  versions: ["2.1"],
};

export { samsungProfile };
