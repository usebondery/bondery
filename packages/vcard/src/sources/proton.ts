import type { VCardSourceProfile } from "#sources/types.js";

/** From `packages/tests/sample-data/proton/contacts.vcf`. */
const protonProfile: VCardSourceProfile<"proton"> = {
  fixture: "proton/contacts.vcf",
  id: "proton",
  prodIdPatterns: [/ProtonMail/iu],
  quirks: ["item-group-prefix"],
  versions: ["4.0"],
};

export { protonProfile };
