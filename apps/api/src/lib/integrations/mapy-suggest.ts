/**
 * Address and place autocomplete from the Mapy.com /v1/suggest API.
 *
 * Separate from the geocoder because it answers while someone types, not while an import runs:
 * it caches nothing, and a failure gives back an empty list rather than an error.
 */

import logger from "../platform/logger.js";
import { getMapsClient } from "./mapy-client.js";

/** How many suggestions the autocomplete asks Mapy.com for. */
const SUGGEST_LIMIT = "8";

/** What the caller is looking for: a street address, or a town. */
type MapsSuggestMode = "address" | "place";

/** Result types Mapy.com returns for each suggestion mode. */
const SUGGEST_TYPES: Record<MapsSuggestMode, string> = {
  address: "regional.address,regional.street,regional.municipality",
  place: "regional.municipality",
};

/**
 * Returns the raw suggestion items for the caller to map, and an empty list when Mapy.com fails:
 * a partial suggestion list is worth more to someone typing an address than an error.
 *
 * A deployment with no maps key never gets here, because the route is gated on the `maps`
 * feature and answers 404. Returning an empty list for that case would pretend the feature
 * works (ADR 0038 section 9).
 */
async function suggestPlaces(search: string, mode: MapsSuggestMode): Promise<unknown[]> {
  const trimmed = search.trim();
  const client = getMapsClient();

  if (!trimmed || !client) {
    return [];
  }

  const upstream = new URL(`${client.baseUrl}/v1/suggest`);
  upstream.searchParams.set("apikey", client.apiKey);
  upstream.searchParams.set("query", trimmed);
  upstream.searchParams.set("lang", "en");
  upstream.searchParams.set("limit", SUGGEST_LIMIT);
  upstream.searchParams.set("type", SUGGEST_TYPES[mode]);

  try {
    const response = await fetch(upstream.toString(), {
      headers: { Accept: "application/json" },
      method: "GET",
    });

    if (!response.ok) {
      logger.warn({ mode, status: response.status }, "[mapy] Suggest request failed");
      return [];
    }

    const payload = await response.json();

    // Mapy.com has answered under all three names. Accept whichever arrives.
    for (const key of ["items", "result", "results"] as const) {
      const candidate = payload?.[key];
      if (Array.isArray(candidate)) {
        return candidate;
      }
    }
    return [];
  } catch (error) {
    logger.error({ err: error, mode }, "[mapy] Suggest error");
    return [];
  }
}

export type { MapsSuggestMode };
export { suggestPlaces };
