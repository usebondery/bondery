import type { VCardSourceId } from "@bondery/schemas";
import { appleProfile } from "#sources/apple.js";
import { googleProfile } from "#sources/google.js";
import { protonProfile } from "#sources/proton.js";
import { samsungProfile } from "#sources/samsung.js";
import type { VCardSourceProfile } from "#sources/types.js";

/** Sources with a real export in the test corpus. Nextcloud waits on a supplied fixture. */
type DetectableVCardSourceId = Exclude<VCardSourceId, "other" | "nextcloud">;

const VCARD_SOURCE_PROFILES: Record<DetectableVCardSourceId, VCardSourceProfile> = {
  apple: appleProfile,
  google: googleProfile,
  proton: protonProfile,
  samsung: samsungProfile,
};

export type { DetectableVCardSourceId };
export { VCARD_SOURCE_PROFILES };
