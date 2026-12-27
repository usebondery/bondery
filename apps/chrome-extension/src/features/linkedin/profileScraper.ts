import {
  type ScrapedLinkedInProfile,
  scrapeLinkedInProfile as scrapeLinkedInProfileUncached,
} from "@bondery/connectors/linkedin";
import { getLinkedInHost } from "./host";

/**
 * Caching policy for LinkedIn scrapes. It lives here, not in `@bondery/connectors`, because the
 * package keeps no state between calls.
 */
const profileCache = new Map<string, ScrapedLinkedInProfile>();
const inflightScrapes = new Map<string, Promise<ScrapedLinkedInProfile>>();

/** Only cache profiles that include history so a later scrape can recover empty Voyager. */
function shouldCacheProfile(profile: ScrapedLinkedInProfile): boolean {
  return profile.workHistory.length > 0 || profile.educationHistory.length > 0;
}

/** Scrapes a LinkedIn profile once per handle: serves the cache, and joins an in-flight scrape. */
async function scrapeLinkedInProfile(
  handle: string,
  options?: { skipNetworkLogos?: boolean },
): Promise<ScrapedLinkedInProfile> {
  const host = getLinkedInHost();
  if (!host.debug) {
    const cached = profileCache.get(handle);
    if (cached) {
      return cached;
    }
  }
  const inflight = inflightScrapes.get(handle);
  if (inflight !== undefined) {
    return inflight;
  }

  const promise = (async () => {
    const profile = await scrapeLinkedInProfileUncached(host, handle, {
      skipNetworkLogos: options?.skipNetworkLogos,
    });
    if (shouldCacheProfile(profile)) {
      profileCache.set(handle, profile);
    }
    return profile;
  })();

  inflightScrapes.set(handle, promise);
  try {
    return await promise;
  } finally {
    inflightScrapes.delete(handle);
  }
}

export { profileCache, scrapeLinkedInProfile };
