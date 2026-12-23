import type { VCardSourceId } from "@bondery/schemas";

export type VCardVersion = "2.1" | "3.0" | "4.0";

/**
 * Syntax quirks seen in real exports. Detection input and documentation only.
 * Parser behaviour stays generic in `parse/`.
 */
export type VCardQuirk =
  /** A property names its charset, as in `N;CHARSET=windows-1250:`. */
  | "charset-parameter"
  | "inline-base64-photo"
  | "item-group-prefix"
  /** A Microsoft-only property such as `X-MS-OL-DESIGN` or `X-MS-CARDPICTURE`. */
  | "ms-outlook-properties"
  | "quoted-printable"
  | "samsung-adr";

/** Sources that own a profile: every source id except the generic `other` tile. */
export type ProfiledVCardSourceId = Exclude<VCardSourceId, "other">;

export interface VCardSourceProfile<Id extends ProfiledVCardSourceId = ProfiledVCardSourceId> {
  /** Path of a fixture under `packages/tests/sample-data`. */
  fixture: string;
  id: Id;
  /** Match against the PRODID property. */
  prodIdPatterns: readonly RegExp[];
  /** Syntax quirks seen in real exports. */
  quirks: readonly VCardQuirk[];
  /** vCard versions this app's export produces. */
  versions: readonly VCardVersion[];
}
