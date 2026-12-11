/**
 * Contact-app origins for a contacts-file import. Presentation and detection share this list.
 * The file is usually a vCard. Outlook also exports a CSV, and the same source id covers both.
 * `"other"` is the generic tile. It is never a detection result.
 */
const VCARD_SOURCE_IDS = [
  "proton",
  "google",
  "samsung",
  "nextcloud",
  "apple",
  "outlook",
  "seznam",
  "other",
] as const;

type VCardSourceId = (typeof VCARD_SOURCE_IDS)[number];

export type { VCardSourceId };
export { VCARD_SOURCE_IDS };
