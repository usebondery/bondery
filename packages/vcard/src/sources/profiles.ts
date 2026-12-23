import type { VCardSourceId } from "@bondery/schemas";
import { appleProfile } from "#sources/apple.js";
import { googleProfile } from "#sources/google.js";
import { outlookProfile } from "#sources/outlook.js";
import { protonProfile } from "#sources/proton.js";
import { samsungProfile } from "#sources/samsung.js";
import { seznamProfile } from "#sources/seznam.js";
import type { VCardSourceProfile } from "#sources/types.js";

/**
 * Sources the detector never returns.
 *
 * - `other` is the generic tile, not an app.
 * - `nextcloud` has no fixture yet.
 * - `seznam` writes a bare 4.0 card: no PRODID and no quirk. Detecting it would mislabel other
 *   apps, so the user picks the tile.
 */
const UNDETECTABLE_VCARD_SOURCE_IDS = ["other", "nextcloud", "seznam"] as const;

type UndetectableVCardSourceId = (typeof UNDETECTABLE_VCARD_SOURCE_IDS)[number];

/** Sources the detector can return. Each one has a profile in {@link VCARD_SOURCE_PROFILES}. */
type DetectableVCardSourceId = Exclude<VCardSourceId, UndetectableVCardSourceId>;

/** Detection input. One profile for each detectable source, and no other. */
const VCARD_SOURCE_PROFILES: {
  [Id in DetectableVCardSourceId]: VCardSourceProfile<Id>;
} = {
  apple: appleProfile,
  google: googleProfile,
  outlook: outlookProfile,
  proton: protonProfile,
  samsung: samsungProfile,
};

/**
 * Profiles of sources that have a fixture but are not detected. They document the format and let
 * a test prove that detection returns null for the fixture. The detector does not read them.
 */
const UNDETECTED_VCARD_SOURCE_PROFILES: {
  [Id in Exclude<UndetectableVCardSourceId, "other">]?: VCardSourceProfile<Id>;
} = {
  seznam: seznamProfile,
};

export type { DetectableVCardSourceId, UndetectableVCardSourceId };
export { UNDETECTABLE_VCARD_SOURCE_IDS, UNDETECTED_VCARD_SOURCE_PROFILES, VCARD_SOURCE_PROFILES };
