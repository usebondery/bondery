import { prisma } from "@bondery/db";
import { formatPlaceLabel } from "@bondery/helpers/address";
import logger from "../platform/logger.js";
import { fetchMaps, getMapsClient, type MapsClient } from "./mapy-client.js";

/** Cache entries older than this are refreshed from the upstream API. */
const GEOCODE_CACHE_TTL_DAYS = 180;

/** HTTP answers that mean "this text is no place", not "ask me later". */
const UNREADABLE_QUERY_STATUSES: ReadonlySet<number> = new Set([400, 404, 422]);

/** This deployment holds no Mapy.com key, so nobody can answer. */
class MapsNotConfiguredError extends Error {
  constructor() {
    super("Maps is not available on this deployment");
    this.name = "MapsNotConfiguredError";
  }
}

/**
 * The geocoding calls of the app.
 *
 * A test injects a deterministic stand-in through `setGeocoderForTests`.
 */
type Geocoder = {
  /** For a caller that saves without coordinates when maps fails. It never throws. */
  cachedGeocodeLocation: (location: string) => Promise<CachedGeocodeResult | null>;
  /** `null` means that no such place exists. It throws when Mapy.com gave no answer. */
  lookUpPlace: (location: string) => Promise<CachedGeocodeResult | null>;
  /** `null` means that no such street exists. It throws when Mapy.com gave no answer. */
  lookUpStreet: (query: string, expectedCity: string) => Promise<GeocodeResult | null>;
  timezoneForCoordinates: (lat: number, lon: number) => Promise<string | null>;
};

const defaultGeocoder: Geocoder = {
  cachedGeocodeLocation: (location) => cachedGeocodeLinkedInLocation(location),
  lookUpPlace: (location) => lookUpPlace(location),
  lookUpStreet: (query, expectedCity) => lookUpStreet(query, expectedCity),
  timezoneForCoordinates: (lat, lon) => getTimezoneForCoordinates(lat, lon),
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

type RegionalEntry = { isoCode?: string; name: string; type: string };

/** The first result of a `/v1/geocode` answer. */
type GeocodeItem = {
  name?: string;
  position?: { lat?: unknown; lon?: unknown };
  regionalStructure?: RegionalEntry[];
  type?: string;
  zip?: unknown;
};

/**
 * Sends one geocode request and gives its first result.
 *
 * `null` means that Mapy.com answered and knows no such place. A failed request throws, so that no
 * caller stores "no such place" for a place nobody looked up.
 */
async function requestGeocode(
  client: MapsClient,
  params: Record<string, string>,
): Promise<GeocodeItem | null> {
  const response = await fetchMaps(client, "/v1/geocode", { lang: "en", limit: "1", ...params });
  if (UNREADABLE_QUERY_STATUSES.has(response.status)) {
    return null;
  }
  if (!response.ok) {
    throw new Error(`Mapy.com geocode answered HTTP ${response.status}`);
  }
  const payload: unknown = await response.json();
  const items = (payload as { items?: unknown } | null)?.items;
  return Array.isArray(items) ? ((items[0] as GeocodeItem | undefined) ?? null) : null;
}

function toGeocodeResult(item: GeocodeItem, query: string): GeocodeResult | null {
  const lat = item.position?.lat;
  const lon = item.position?.lon;
  if (typeof lat !== "number" || typeof lon !== "number") {
    return null;
  }

  const regional = Array.isArray(item.regionalStructure) ? item.regionalStructure : [];
  const city =
    regional.find(
      (entry) =>
        (entry.type === "regional.municipality" || entry.type === "regional.municipality_part") &&
        entry.name !== "",
    )?.name ?? null;
  const state = regional.filter((entry) => entry.type === "regional.region").at(-1)?.name ?? null;
  const country = regional.filter((entry) => entry.type === "regional.country").at(-1);
  const countryCode = country?.isoCode ?? null;

  return {
    city,
    country: country?.name ?? null,
    countryCode,
    formattedLabel: formatPlaceLabel({ city, countryCode, state }),
    lat,
    locationEwkt: `SRID=4326;POINT(${lon} ${lat})`,
    lon,
    name: item.name ?? query,
    postalCode: typeof item.zip === "string" && item.zip.length > 0 ? item.zip : null,
    state,
    stateCode: null,
  };
}

/** Asks Mapy.com for a city, region or country, for example a LinkedIn location string. */
async function geocodePlace(client: MapsClient, location: string): Promise<GeocodeResult | null> {
  const { query, locality } = parseLinkedInLocation(location);
  const item = await requestGeocode(client, {
    query,
    type: "regional",
    ...(locality ? { locality } : {}),
  });
  return item && toGeocodeResult(item, query);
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

async function getTimezoneForCoordinates(lat: number, lon: number): Promise<string | null> {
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

/** Result types that name an area. They do not confirm a street. */
const AREA_RESULT_TYPES: ReadonlySet<string> = new Set([
  "regional.country",
  "regional.municipality",
  "regional.municipality_part",
  "regional.quarter",
  "regional.region",
]);

/** True when one city name contains the other, so "Praha 1" and "Praha" match. */
function isSameCity(left: string, right: string): boolean {
  const first = left.trim().toLowerCase();
  const second = right.trim().toLowerCase();
  return first.includes(second) || second.includes(first);
}

/**
 * Asks Mapy.com for a street address.
 *
 * `null` means that Mapy.com answered and knows no such street in `expectedCity`. A failed request
 * throws. An empty `expectedCity` accepts any city.
 */
async function lookUpStreet(query: string, expectedCity: string): Promise<GeocodeResult | null> {
  const trimmed = query.trim();
  if (!trimmed) {
    return null;
  }
  const client = getMapsClient();
  if (!client) {
    throw new MapsNotConfiguredError();
  }

  const item = await requestGeocode(client, { query: trimmed });
  if (!item || AREA_RESULT_TYPES.has(item.type ?? "")) {
    return null;
  }
  const result = toGeocodeResult(item, trimmed);
  const isOtherCity =
    expectedCity !== "" && Boolean(result?.city) && !isSameCity(result?.city ?? "", expectedCity);
  return isOtherCity ? null : result;
}

/** Combined geocode + timezone result returned by the cached helper. */
interface CachedGeocodeResult {
  geo: GeocodeResult;
  timezone: string | null;
}

/** Like `lookUpPlace`, for a caller that saves without coordinates when maps fails. */
async function cachedGeocodeLinkedInLocation(
  location: string,
): Promise<CachedGeocodeResult | null> {
  try {
    return await lookUpPlace(location);
  } catch (error) {
    if (error instanceof MapsNotConfiguredError) {
      // Debug, not warn: the boot log already says once that maps is not configured.
      logger.debug("[mapy] Maps is not available on this deployment, skipping geocode");
    } else {
      logger.error({ err: error, location: location.trim() }, "[mapy] Geocode error");
    }
    return null;
  }
}

/**
 * A city, region or country with its time zone, from the cache or from Mapy.com.
 *
 * `null` means that no such place exists. It throws when Mapy.com gave no answer.
 */
async function lookUpPlace(location: string): Promise<CachedGeocodeResult | null> {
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
    throw new MapsNotConfiguredError();
  }

  const geo = await geocodePlace(client, location);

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

export type { CachedGeocodeResult, GeocodeResult, Geocoder };
export {
  cachedGeocodeLinkedInLocation,
  getGeocoder,
  getTimezoneForCoordinates,
  setGeocoderForTests,
};
