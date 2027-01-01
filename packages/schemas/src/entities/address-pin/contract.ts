import type { z } from "zod";
import type {
  addressesWithoutPinResponseSchema,
  addressPinProgressSchema,
  addressPinStateSchema,
  addressWithoutPinSchema,
  setAddressPinRequestSchema,
} from "#entities/address-pin/schema.js";
import type {
  AddressesWithoutPinResponse,
  AddressPinProgress,
  AddressPinState,
  AddressWithoutPin,
  SetAddressPinRequest,
} from "#entities/address-pin/types.js";
import type { Assert, IsEqual } from "#internal/type-equality.js";

export type _AddressPinState = Assert<
  IsEqual<AddressPinState, z.infer<typeof addressPinStateSchema>>
>;
export type _AddressPinProgress = Assert<
  IsEqual<AddressPinProgress, z.infer<typeof addressPinProgressSchema>>
>;
export type _AddressWithoutPin = Assert<
  IsEqual<AddressWithoutPin, z.infer<typeof addressWithoutPinSchema>>
>;
export type _AddressesWithoutPinResponse = Assert<
  IsEqual<AddressesWithoutPinResponse, z.infer<typeof addressesWithoutPinResponseSchema>>
>;
export type _SetAddressPinRequest = Assert<
  IsEqual<SetAddressPinRequest, z.infer<typeof setAddressPinRequestSchema>>
>;
