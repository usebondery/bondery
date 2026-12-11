/** Short client names stored in `carddav_devices.client_family`. */
type ClientFamily = "AddressBookCore" | "DAVx5" | "dataaccessd" | "Thunderbird" | "other";

const FAMILY_PATTERNS: readonly (readonly [RegExp, ClientFamily])[] = [
  [/dataaccessd/iu, "dataaccessd"],
  [/AddressBookCore/iu, "AddressBookCore"],
  [/DAVx5|DAVdroid/iu, "DAVx5"],
  [/Thunderbird/iu, "Thunderbird"],
];

/**
 * Names the CardDAV client from its User-Agent. iOS sends `dataaccessd`, macOS Contacts sends
 * `AddressBookCore`. The result is a fixed label, never the raw header.
 */
export function deriveClientFamily(userAgent: string | undefined): ClientFamily {
  if (!userAgent) {
    return "other";
  }
  return FAMILY_PATTERNS.find(([pattern]) => pattern.test(userAgent))?.[1] ?? "other";
}
