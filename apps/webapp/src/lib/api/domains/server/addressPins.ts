import "server-only";

import { API_ROUTES } from "@bondery/helpers/globals/paths";
import type { AddressesWithoutPinResponse, AddressPinProgress } from "@bondery/schemas";
import { addressesWithoutPinResponseSchema, addressPinProgressSchema } from "@bondery/schemas";
import {
  type AddressesWithoutPinParams,
  buildAddressesWithoutPinPath,
} from "@/lib/api/resources/addressPins";
import { serverApiJson } from "@/lib/api/server";

export async function getAddressPinProgressServer(): Promise<AddressPinProgress> {
  return serverApiJson(API_ROUTES.CONTACTS_ADDRESS_PINS_PROGRESS, addressPinProgressSchema);
}

export async function getAddressesWithoutPinServer(
  params: AddressesWithoutPinParams,
): Promise<AddressesWithoutPinResponse> {
  return serverApiJson(buildAddressesWithoutPinPath(params), addressesWithoutPinResponseSchema);
}
