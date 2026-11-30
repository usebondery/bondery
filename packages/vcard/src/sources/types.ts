import type { VCardSourceId } from "@bondery/schemas";

export type VCardVersion = "2.1" | "3.0" | "4.0";

/**
 * Syntax quirks seen in real exports. Detection input and documentation only.
 * Parser behaviour stays generic in `parse/`.
 */
export type VCardQuirk =
  | "inline-base64-photo"
  | "item-group-prefix"
  | "quoted-printable"
  | "samsung-adr";

export interface VCardSourceProfile {
  /** Path of a fixture under `packages/tests/sample-data`. */
  fixture: string;
  id: Exclude<VCardSourceId, "other">;
  /** Match against the PRODID property. */
  prodIdPatterns: readonly RegExp[];
  /** Syntax quirks seen in real exports. */
  quirks: readonly VCardQuirk[];
  /** vCard versions this app's export produces. */
  versions: readonly VCardVersion[];
}
