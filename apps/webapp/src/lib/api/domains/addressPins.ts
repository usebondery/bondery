import { API_ROUTES } from "@bondery/helpers/globals/paths";
import type {
  AddressesWithoutPinResponse,
  AddressPinProgress,
  SetAddressPinRequest,
} from "@bondery/schemas";
import { addressesWithoutPinResponseSchema, addressPinProgressSchema } from "@bondery/schemas";
import { clientApiJson, clientApiSend } from "@/lib/api/client";
import {
  type AddressesWithoutPinParams,
  buildAddressesWithoutPinPath,
} from "@/lib/api/resources/addressPins";

export async function getAddressPinProgress(): Promise<AddressPinProgress> {
  return clientApiJson(API_ROUTES.CONTACTS_ADDRESS_PINS_PROGRESS, addressPinProgressSchema);
}

export async function getAddressesWithoutPin(
  params: AddressesWithoutPinParams,
): Promise<AddressesWithoutPinResponse> {
  return clientApiJson(buildAddressesWithoutPinPath(params), addressesWithoutPinResponseSchema);
}

/** Keeps the address as it is, or puts it back in the list of addresses to review. */
export async function setAddressKept(addressId: string, isKept: boolean): Promise<void> {
  await clientApiSend(
    `${API_ROUTES.CONTACTS_ADDRESS_PINS}/${addressId}/${isKept ? "keep" : "restore"}`,
    { method: "PATCH" },
  );
}

export async function setAddressPin(addressId: string, body: SetAddressPinRequest): Promise<void> {
  await clientApiSend(`${API_ROUTES.CONTACTS_ADDRESS_PINS}/${addressId}`, {
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
    method: "PUT",
  });
}
