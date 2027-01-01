import { API_ROUTES } from "@bondery/helpers/globals/paths";

export interface AddressesWithoutPinParams {
  /** `true` lists the addresses that the user decided to keep without a pin. */
  isKept: boolean;
  offset: number;
}

/** Rows in one request. The list shows three at first, so one page is enough for most imports. */
export const ADDRESSES_WITHOUT_PIN_PAGE_SIZE = 25;

export function buildAddressesWithoutPinPath({
  isKept,
  offset,
}: AddressesWithoutPinParams): string {
  const search = new URLSearchParams({
    avatarSize: "small",
    kept: String(isKept),
    limit: String(ADDRESSES_WITHOUT_PIN_PAGE_SIZE),
    offset: String(offset),
  });
  return `${API_ROUTES.CONTACTS_ADDRESS_PINS_MISSING}?${search.toString()}`;
}
