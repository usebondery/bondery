import type { z } from "zod";
import type { contactAddressFieldsSchema } from "#entities/address/schema.js";
import type {
  geocodeSuggestResponseSchema,
  geocodeTimezoneResponseSchema,
} from "#geocode/schema.js";
import type {
  GeocodeSuggestAddress,
  GeocodeSuggestResponse,
  GeocodeTimezoneResponse,
} from "#geocode/types.js";
import type { Assert, IsEqual } from "#internal/type-equality.js";

export type _GeocodeSuggestAddress = Assert<
  IsEqual<GeocodeSuggestAddress, z.infer<typeof contactAddressFieldsSchema>>
>;
export type _GeocodeSuggestResponse = Assert<
  IsEqual<GeocodeSuggestResponse, z.infer<typeof geocodeSuggestResponseSchema>>
>;
export type _GeocodeTimezoneResponse = Assert<
  IsEqual<GeocodeTimezoneResponse, z.infer<typeof geocodeTimezoneResponseSchema>>
>;
