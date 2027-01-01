import type { PaginationMeta } from "#entities/_shared/types.js";
import type { ContactAddressGranularity } from "#entities/address/types.js";
import type { ContactPreview } from "#entities/contact/types.js";

/**
 * `running` adds pins now. `delayed` waits for the map service, which gave no answer.
 * `idle` has nothing to do.
 */
export type AddressPinState = "delayed" | "idle" | "running";

/** Progress of the newest run of map pin lookups. */
export interface AddressPinProgress {
  completedCount: number;
  foundCount: number;
  notFoundCount: number;
  state: AddressPinState;
  totalCount: number;
}

/** A saved address that the map service does not know. */
export interface AddressWithoutPin {
  contact: ContactPreview;
  id: string;
  value: string;
}

export interface AddressesWithoutPinResponse {
  addresses: AddressWithoutPin[];
  pagination: PaginationMeta;
}

/** The place that a person chose for a saved address. */
export interface SetAddressPinRequest {
  addressCity: string | null;
  addressCountry: string | null;
  addressCountryCode: string | null;
  addressGranularity: ContactAddressGranularity;
  addressState: string | null;
  latitude: number;
  longitude: number;
  timezone: string | null;
}
