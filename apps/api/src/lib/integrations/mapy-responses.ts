/** The parts of the Mapy.com responses that Bondery reads. */
import { z } from "zod";

const regionalEntrySchema = z.object({
  isoCode: z.string().nullish(),
  name: z.string(),
  type: z.string(),
});

const geocodeItemSchema = z.object({
  name: z.string().nullish(),
  position: z.object({ lat: z.number(), lon: z.number() }).nullish(),
  regionalStructure: z.array(regionalEntrySchema).nullish(),
  type: z.string().nullish(),
  zip: z.string().nullish().catch(null),
});

const geocodeResponseSchema = z.object({ items: z.array(geocodeItemSchema).nullish() });

const timezoneResponseSchema = z.object({
  timezone: z.object({ timezoneName: z.string().min(1) }),
});

/** Mapy.com has answered under all three names. `parseMapSuggestions` checks each item. */
const suggestResponseSchema = z.object({
  items: z.array(z.unknown()).nullish(),
  result: z.array(z.unknown()).nullish(),
  results: z.array(z.unknown()).nullish(),
});

type GeocodeItem = z.output<typeof geocodeItemSchema>;

interface RegionalParts {
  city: string | null;
  country: string | null;
  countryCode: string | null;
  state: string | null;
}

/** Reads the city, the state and the country. The first municipality names the city. */
function regionalPartsOf(item: GeocodeItem): RegionalParts {
  const parts: RegionalParts = { city: null, country: null, countryCode: null, state: null };
  for (const entry of item.regionalStructure ?? []) {
    if (entry.type === "regional.municipality" || entry.type === "regional.municipality_part") {
      parts.city ||= entry.name;
    } else if (entry.type === "regional.region") {
      parts.state = entry.name;
    } else if (entry.type === "regional.country") {
      parts.country = entry.name;
      parts.countryCode = entry.isoCode ?? null;
    }
  }
  return parts;
}

export type { GeocodeItem };
export { geocodeResponseSchema, regionalPartsOf, suggestResponseSchema, timezoneResponseSchema };
