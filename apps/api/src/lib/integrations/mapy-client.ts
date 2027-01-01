/**
 * The Mapy.com credentials this deployment holds, and the one function that sends a request.
 *
 * One module owns the credentials so that every Mapy.com caller reads the same answer to "can
 * this deployment reach maps at all". The module reads no environment variable: the boot wiring
 * passes what the `maps` feature snapshot says the deployment holds, so the placeholder rule is
 * applied in one place and a shipped example value can no longer look like a working key
 * (ADR 0038 section 5).
 */

const MAPS_BASE_URL = "https://api.mapy.com";

/**
 * How long one Mapy.com call may take. A place is a help, never a requirement, so a slow answer
 * is worth less than saving the contact without it.
 */
const MAPS_TIMEOUT_MS = 5000;

/** What this deployment may call Mapy.com with, or `null` when it holds no real key. */
type MapsClient = {
  apiKey: string;
  baseUrl: string;
};

let mapsClient: MapsClient | null = null;

/** Hands the Mapy.com client its credentials, or `null` when maps is not available. */
function configureMapsClient(config: { apiKey: string; baseUrl?: string } | null): void {
  mapsClient = config
    ? { apiKey: config.apiKey, baseUrl: config.baseUrl?.trim() || MAPS_BASE_URL }
    : null;
}

/** The credentials, for the modules that call Mapy.com. `null` means this deployment cannot. */
function getMapsClient(): MapsClient | null {
  return mapsClient;
}

/**
 * True when this deployment can reach Mapy.com.
 *
 * Callers use it to skip geocoding and save a contact without coordinates. They never read the
 * key for themselves.
 */
function isMapsConfigured(): boolean {
  return mapsClient !== null;
}

/** Sends one GET to Mapy.com. Throws when the answer, with its body, takes too long. */
function fetchMaps(
  client: MapsClient,
  path: string,
  params: Record<string, string>,
  options: { timeoutMs?: number } = {},
): Promise<Response> {
  const url = new URL(`${client.baseUrl}${path}`);
  url.searchParams.set("apikey", client.apiKey);
  for (const [name, value] of Object.entries(params)) {
    url.searchParams.set(name, value);
  }

  return fetch(url.toString(), {
    headers: { Accept: "application/json" },
    method: "GET",
    signal: AbortSignal.timeout(options.timeoutMs ?? MAPS_TIMEOUT_MS),
  });
}

export type { MapsClient };
export { configureMapsClient, fetchMaps, getMapsClient, isMapsConfigured };
