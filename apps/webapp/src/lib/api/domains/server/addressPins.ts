import "server-only";

import type { AddressesWithoutPinResponse } from "@bondery/schemas";
import { addressesWithoutPinResponseSchema } from "@bondery/schemas";
import {
  type AddressesWithoutPinParams,
  buildAddressesWithoutPinPath,
} from "@/lib/api/resources/addressPins";
import { serverApiJson } from "@/lib/api/server";

export async function getAddressesWithoutPinServer(
  params: AddressesWithoutPinParams,
): Promise<AddressesWithoutPinResponse> {
  return serverApiJson(buildAddressesWithoutPinPath(params), addressesWithoutPinResponseSchema);
}
