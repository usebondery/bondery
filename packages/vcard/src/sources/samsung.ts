import type { VCardSourceProfile } from "#sources/types.js";

/** From `packages/tests/sample-data/samsung/contacts.vcf`. */
const samsungProfile: VCardSourceProfile<"samsung"> = {
  fixture: "samsung/contacts.vcf",
  id: "samsung",
  prodIdPatterns: [],
  quirks: ["charset-parameter", "quoted-printable", "inline-base64-photo", "samsung-adr"],
  versions: ["2.1"],
};

export { samsungProfile };
