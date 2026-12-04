import type { VCardSourceProfile } from "#sources/types.js";

/** From `packages/tests/sample-data/iphone/iphone.vcf`. */
const appleProfile: VCardSourceProfile<"apple"> = {
  fixture: "iphone/iphone.vcf",
  id: "apple",
  prodIdPatterns: [/Apple Inc/iu],
  quirks: [],
  versions: ["3.0"],
};

export { appleProfile };
