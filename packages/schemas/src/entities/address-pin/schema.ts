import { z } from "zod";
import { makePaginatedListResponseSchema } from "#entities/_shared/schema.js";
import { contactAddressGranularitySchema } from "#entities/address/schema.js";
import type {
  AddressesWithoutPinResponse,
  AddressPinProgress,
  AddressPinState,
  AddressWithoutPin,
  SetAddressPinRequest,
} from "#entities/address-pin/types.js";
import { contactPreviewSchema } from "#entities/contact/schema.js";

export const addressPinStateSchema = z.enum([
  "delayed",
  "idle",
  "running",
]) satisfies z.ZodType<AddressPinState>;

export const addressPinProgressSchema = z.object({
  completedCount: z.number().int().describe("Addresses with an answer, found or not"),
  foundCount: z.number().int().describe("Addresses that got a map pin"),
  notFoundCount: z.number().int().describe("Addresses that the map service does not know"),
  state: addressPinStateSchema.describe(
    "`running` adds pins now, `delayed` waits for the map service, `idle` has nothing to do",
  ),
  totalCount: z.number().int().describe("Addresses in the newest run"),
}) satisfies z.ZodType<AddressPinProgress>;

export const addressWithoutPinSchema = z.object({
  contact: contactPreviewSchema.describe("Contact that has the address"),
  id: z.string().describe("Address identifier"),
  value: z.string().describe("The address as it is saved"),
}) satisfies z.ZodType<AddressWithoutPin>;

export const addressesWithoutPinResponseSchema = makePaginatedListResponseSchema(
  "addresses",
  addressWithoutPinSchema,
) satisfies z.ZodType<AddressesWithoutPinResponse>;

export const setAddressPinRequestSchema = z.object({
  addressCity: z.string().nullable().describe("City name of the chosen place"),
  addressCountry: z.string().nullable().describe("Country name of the chosen place"),
  addressCountryCode: z
    .string()
    .nullable()
    .describe("ISO 3166-1 alpha-2 country code of the chosen place"),
  addressGranularity: contactAddressGranularitySchema.describe("How exact the chosen place is"),
  addressState: z.string().nullable().describe("State or region name of the chosen place"),
  latitude: z.number().min(-90).max(90).describe("Latitude in decimal degrees"),
  longitude: z.number().min(-180).max(180).describe("Longitude in decimal degrees"),
  timezone: z.string().nullable().describe("IANA timezone name of the chosen place"),
}) satisfies z.ZodType<SetAddressPinRequest>;
