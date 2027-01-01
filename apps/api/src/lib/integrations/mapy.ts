import { prisma } from "@bondery/db";
import { formatPlaceLabel } from "@bondery/helpers/address";
import logger from "../platform/logger.js";
import { fetchMaps, getMapsClient, type MapsClient } from "./mapy-client.js";

/** Cache entries older than this are refreshed from the upstream API. */
const GEOCODE_CACHE_TTL_DAYS = 180;

/**
 * The geocoding calls an address-enriching import needs.
 *
 * A vCard import resolves every address through Mapy.com, so the parse depends on network access
 * and an API key. A test injects a deterministic stand-in through `setGeocoderForTests`.
 */
type Geocoder = {
  cachedGeocodeLocation: (location: string) => Promise<CachedGeocodeResult | null>;
  timezoneForCoordinates: (lat: number, lon: number) => Promise<string | null>;
  validateStreet: (query: string, expectedCity: string) => Promise<GeocodeResult | null>;
};

const defaultGeocoder: Geocoder = {
  cachedGeocodeLocation: (location) => cachedGeocodeLinkedInLocation(location),
  timezoneForCoordinates: (lat, lon) => getTimezoneForCoordinates(lat, lon),
  validateStreet: (query, expectedCity) => validateStreetAddress(query, expectedCity),
};

let activeGeocoder: Geocoder | null = null;

/** The process geocoder. Production leaves the default, which calls Mapy.com. */
function getGeocoder(): Geocoder {
  activeGeocoder ??= defaultGeocoder;
  return activeGeocoder;
}

/** Test hook: inject a geocoder, or `null` to restore the Mapy.com client. */
function setGeocoderForTests(geocoder: Geocoder | null): void {
  activeGeocoder = geocoder;
}

/** Structured result from geocoding a LinkedIn location string. */
interface GeocodeResult {
  city: string | null;
  country: string | null;
  countryCode: string | null;
  formattedLabel: string | null;
  /** Latitude — used for subsequent timezone lookup, NOT for DB insert (generated column). */
  lat: number;
  /** PostGIS EWKT string for direct insert/update of the `location` geography column. */
  locationEwkt: string;
  /** Longitude — used for subsequent timezone lookup, NOT for DB insert (generated column). */
  lon: number;
  name: string;
  postalCode: string | null;
  state: string | null;
  stateCode: string | null;
}

/**
 * Parses a LinkedIn location string into a query and optional locality (country)
 * for the mapy.com geocode API.
 */
function parseLinkedInLocation(location: string): { query: string; locality?: string } {
  const trimmed = location.trim();
  const parts = trimmed
    .split(", ")
    .map((s) => s.trim())
    .filter(Boolean);

  const [query, ...rest] = parts;
  if (query === undefined) {
    return { query: trimmed };
  }

  const locality = rest.at(-1);
  if (locality === undefined) {
    return { query };
  }

  return { locality, query };
}

/**
 * Asks Mapy.com for a LinkedIn-scraped location string.
 *
 * `null` means that Mapy.com answered and knows no such place. A failed request throws, so that
 * the cache never stores "no such place" for a place nobody looked up.
 */
async function geocodePlace(client: MapsClient, location: string): Promise<GeocodeResult | null> {
  const { query, locality } = parseLinkedInLocation(location);

  const response = await fetchMaps(client, "/v1/geocode", {
    lang: "en",
    limit: "1",
    query,
    type: "regional",
    ...(locality ? { locality } : {}),
  });
  if (!response.ok) {
    throw new Error(`Mapy.com geocode answered HTTP ${response.status}`);
  }

  const payload = await response.json();
  const items = Array.isArray(payload?.items) ? payload.items : [];

  if (items.length === 0) {
    return null;
  }

  const [item] = items;
  const { position } = item;

  if (!position || typeof position.lat !== "number" || typeof position.lon !== "number") {
    return null;
  }

  const regional: Array<{ name: string; type: string; isoCode?: string }> = Array.isArray(
    item.regionalStructure,
  )
    ? item.regionalStructure
    : [];

  let city: string | null = null;
  let state: string | null = null;
  const stateCode: string | null = null;
  let country: string | null = null;
  let countryCode: string | null = null;

  for (const entry of regional) {
    if (entry.type === "regional.municipality" || entry.type === "regional.municipality_part") {
      if (city === null || city === "") {
        city = entry.name;
      }
    } else if (entry.type === "regional.region") {
      state = entry.name;
    } else if (entry.type === "regional.country") {
      country = entry.name;
      countryCode = entry.isoCode ?? null;
    }
  }

  return {
    city,
    country,
    countryCode,
    formattedLabel: formatPlaceLabel({ city, countryCode, state }),
    lat: position.lat,
    locationEwkt: `SRID=4326;POINT(${position.lon} ${position.lat})`,
    lon: position.lon,
    name: item.name ?? query,
    postalCode: typeof item.zip === "string" && item.zip.length > 0 ? item.zip : null,
    state,
    stateCode,
  };
}

/** Asks Mapy.com for the time zone of a point. Throws on a failed request, as `geocodePlace` does. */
async function lookUpTimezone(
  client: MapsClient,
  lat: number,
  lon: number,
): Promise<string | null> {
  const response = await fetchMaps(client, "/v1/timezone/coordinate", {
    lang: "en",
    lat: String(lat),
    lon: String(lon),
  });
  if (!response.ok) {
    throw new Error(`Mapy.com timezone lookup answered HTTP ${response.status}`);
  }

  const payload = await response.json();
  const timezoneName = payload?.timezone?.timezoneName;

  return typeof timezoneName === "string" && timezoneName.length > 0 ? timezoneName : null;
}

export async function getTimezoneForCoordinates(lat: number, lon: number): Promise<string | null> {
  const client = getMapsClient();

  if (!Number.isFinite(lat) || !Number.isFinite(lon) || !client) {
    return null;
  }

  try {
    return await lookUpTimezone(client, lat, lon);
  } catch (error) {
    logger.error({ err: error }, "[mapy] Timezone lookup error");
    return null;
  }
}

export async function validateStreetAddress(
  query: string,
  expectedCity: string,
): Promise<GeocodeResult | null> {
  const trimmed = query.trim();
  const client = getMapsClient();

  if (!trimmed || !client) {
    return null;
  }

  try {
    const response = await fetchMaps(client, "/v1/geocode", {
      lang: "en",
      limit: "1",
      query: trimmed,
    });

    if (!response.ok) {
      logger.error(
        { address: trimmed, status: response.status },
        "[mapy] Address validation geocode failed",
      );
      return null;
    }

    const payload = await response.json();
    const items = Array.isArray(payload?.items) ? payload.items : [];

    if (items.length === 0) {
      return null;
    }

    const [item] = items;
    const { position } = item;

    if (!position || typeof position.lat !== "number" || typeof position.lon !== "number") {
      return null;
    }

    const resultType: string = item.type ?? "";
    const ADMIN_REGION_TYPES = new Set([
      "regional.municipality",
      "regional.municipality_part",
      "regional.quarter",
      "regional.region",
      "regional.country",
    ]);
    if (ADMIN_REGION_TYPES.has(resultType)) {
      return null;
    }

    const regional: Array<{ name: string; type: string; isoCode?: string }> = Array.isArray(
      item.regionalStructure,
    )
      ? item.regionalStructure
      : [];

    let city: string | null = null;
    let state: string | null = null;
    const stateCode: string | null = null;
    let country: string | null = null;
    let countryCode: string | null = null;

    for (const entry of regional) {
      if (entry.type === "regional.municipality" || entry.type === "regional.municipality_part") {
        if (city === null || city === "") {
          city = entry.name;
        }
      } else if (entry.type === "regional.region") {
        state = entry.name;
      } else if (entry.type === "regional.country") {
        country = entry.name;
        countryCode = entry.isoCode ?? null;
      }
    }

    if (expectedCity && city) {
      const normalizedExpected = expectedCity.trim().toLowerCase();
      const normalizedCity = city.trim().toLowerCase();
      if (
        !normalizedCity.includes(normalizedExpected) &&
        !normalizedExpected.includes(normalizedCity)
      ) {
        return null;
      }
    }

    return {
      city,
      country,
      countryCode,
      formattedLabel: formatPlaceLabel({ city, countryCode, state }),
      lat: position.lat,
      locationEwkt: `SRID=4326;POINT(${position.lon} ${position.lat})`,
      lon: position.lon,
      name: item.name ?? trimmed,
      postalCode: typeof item.zip === "string" && item.zip.length > 0 ? item.zip : null,
      state,
      stateCode,
    };
  } catch (error) {
    logger.error({ address: trimmed, err: error }, "[mapy] Address validation error");
    return null;
  }
}

/** Combined geocode + timezone result returned by the cached helper. */
export interface CachedGeocodeResult {
  geo: GeocodeResult;
  timezone: string | null;
}

export async function cachedGeocodeLinkedInLocation(
  location: string,
): Promise<CachedGeocodeResult | null> {
  const placeKey = location.trim().toLowerCase();
  if (!placeKey) {
    return null;
  }

  const staleThreshold = new Date();
  staleThreshold.setDate(staleThreshold.getDate() - GEOCODE_CACHE_TTL_DAYS);

  try {
    const cached = await prisma.geocodeCache.findFirst({
      where: {
        placeKey,
        updatedAt: { gte: staleThreshold },
      },
    });

    if (cached) {
      if (!cached.geocodeFound) {
        return null;
      }

      if (cached.lat === null || cached.lon === null || cached.locationEwkt === null) {
        return null;
      }

      return {
        geo: {
          city: cached.city ?? null,
          country: cached.country ?? null,
          countryCode: cached.countryCode ?? null,
          formattedLabel:
            formatPlaceLabel({
              city: cached.city,
              countryCode: cached.countryCode,
              state: cached.state,
            }) || null,
          lat: cached.lat,
          locationEwkt: cached.locationEwkt,
          lon: cached.lon,
          name: cached.name ?? placeKey,
          postalCode: null,
          state: cached.state ?? null,
          stateCode: cached.stateCode ?? null,
        },
        timezone: cached.timezone ?? null,
      };
    }
  } catch (error) {
    logger.error({ err: error }, "[mapy] Cache read failed, falling through to live geocode");
  }

  // A deployment without maps writes no row at all. A `geocodeFound: false` row would be a
  // lie about the place, and it would keep every later import from resolving the place once an
  // operator adds a key (ADR 0038 section 9). A failed or late answer writes none either: the
  // row would hide the place for the whole cache lifetime.
  const client = getMapsClient();
  if (!client) {
    // Debug, not warn: an import geocodes once per contact, and the boot log already says
    // once that maps is not configured. The contact is saved without coordinates.
    logger.debug("[mapy] Maps is not available on this deployment, skipping geocode");
    return null;
  }

  let geo: GeocodeResult | null;
  try {
    geo = await geocodePlace(client, location);
  } catch (error) {
    logger.error({ err: error, location: location.trim() }, "[mapy] Geocode error");
    return null;
  }

  let timezone: string | null = null;
  if (geo) {
    try {
      timezone = await lookUpTimezone(client, geo.lat, geo.lon);
    } catch (error) {
      logger.error({ err: error }, "[mapy] Timezone lookup error");
      return { geo, timezone: null };
    }
  }

  try {
    if (geo) {
      await prisma.geocodeCache.upsert({
        create: {
          city: geo.city,
          country: geo.country,
          countryCode: geo.countryCode,
          formattedLabel: geo.formattedLabel,
          geocodeFound: true,
          lat: geo.lat,
          locationEwkt: geo.locationEwkt,
          lon: geo.lon,
          name: geo.name,
          placeKey,
          placeOriginal: location.trim(),
          state: geo.state,
          stateCode: geo.stateCode,
          timezone,
        },
        update: {
          city: geo.city,
          country: geo.country,
          countryCode: geo.countryCode,
          formattedLabel: geo.formattedLabel,
          geocodeFound: true,
          lat: geo.lat,
          locationEwkt: geo.locationEwkt,
          lon: geo.lon,
          name: geo.name,
          placeOriginal: location.trim(),
          state: geo.state,
          stateCode: geo.stateCode,
          timezone,
        },
        where: { placeKey },
      });
    } else {
      await prisma.geocodeCache.upsert({
        create: {
          geocodeFound: false,
          placeKey,
          placeOriginal: location.trim(),
        },
        update: {
          geocodeFound: false,
          placeOriginal: location.trim(),
        },
        where: { placeKey },
      });
    }
  } catch (error) {
    logger.error({ err: error }, "[mapy] Cache upsert failed");
  }

  if (!geo) {
    return null;
  }

  return { geo, timezone };
}

export type { GeocodeResult, Geocoder };
export { getGeocoder, setGeocoderForTests };
