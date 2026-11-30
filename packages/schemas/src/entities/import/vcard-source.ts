/**
 * Contact-app origins for a vCard import. Presentation and detection share this list.
 * `"other"` is the generic tile. It is never a detection result.
 */
const VCARD_SOURCE_IDS = ["proton", "google", "samsung", "nextcloud", "apple", "other"] as const;

type VCardSourceId = (typeof VCARD_SOURCE_IDS)[number];

export type { VCardSourceId };
export { VCARD_SOURCE_IDS };
