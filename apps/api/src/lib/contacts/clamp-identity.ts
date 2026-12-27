import { CONTACT_FIELD_MAX_LENGTHS } from "@bondery/schemas";

const HIGH_SURROGATE_MIN = 0xd8_00;
const HIGH_SURROGATE_MAX = 0xdb_ff;

/** The identity fields that have a length limit. */
type IdentityField = "firstName" | "headline" | "lastName" | "middleName";

/** Trims a value and cuts it to `maxLength` UTF-16 units, the unit `z.string().max()` counts. */
function clampText(value: string, maxLength: number): string {
  const trimmed = value.trim();
  if (trimmed.length <= maxLength) {
    return trimmed;
  }

  // Do not leave half of a surrogate pair at the cut.
  const lastKept = trimmed.charCodeAt(maxLength - 1);
  const isHighSurrogate = lastKept >= HIGH_SURROGATE_MIN && lastKept <= HIGH_SURROGATE_MAX;
  return trimmed.slice(0, isHighSurrogate ? maxLength - 1 : maxLength).trimEnd();
}

/** Trims one identity value and cuts it to the limit of its field. */
function clampIdentityField(field: IdentityField, value: string): string {
  return clampText(value, CONTACT_FIELD_MAX_LENGTHS[field]);
}

/**
 * Cuts the names and the headline to the length the app allows when a person types them
 * (`CONTACT_FIELD_MAX_LENGTHS`).
 *
 * Use it for values that come from a machine: a file, a scraped profile, a device card, a sign-in
 * provider. A person cannot correct those, so a long value is cut and the contact is kept. A typed
 * value does not come here: the request schema refuses it with a message.
 *
 * An absent field stays absent. A middle name or a headline with only spaces becomes `null`.
 */
function clampContactIdentity<T extends Partial<Record<IdentityField, string | null>>>(
  contact: T,
): T {
  const clamped = { ...contact };
  if (typeof contact.firstName === "string") {
    clamped.firstName = clampIdentityField("firstName", contact.firstName);
  }
  if (typeof contact.lastName === "string") {
    clamped.lastName = clampIdentityField("lastName", contact.lastName);
  }
  if (typeof contact.middleName === "string") {
    clamped.middleName = clampIdentityField("middleName", contact.middleName) || null;
  }
  if (typeof contact.headline === "string") {
    clamped.headline = clampIdentityField("headline", contact.headline) || null;
  }
  return clamped;
}

export { clampContactIdentity, clampIdentityField };
