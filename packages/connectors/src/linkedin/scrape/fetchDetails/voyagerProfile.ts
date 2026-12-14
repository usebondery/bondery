/**
 * The Voyager request plan for one profile. It is the only place that decides which profile
 * requests to send. Measured on live accounts (plan section 2.6):
 *
 * 1. `dash/profiles` with the full-profile decoration is the main request. One response carries
 *    identity, bio (`summary`), location (`geoLocation`, `locationName`), positions and
 *    educations, with most logos inlined.
 * 2. `graphql` runs only when the bio and the location are both still missing. It never supplies
 *    a bio (it carries none). It can supply the location and the identity.
 * 3. The position list (`profilePositions`) is a follow-up of the work history section. It runs
 *    only when the response inlined no position. See `workHistoryFetch.ts`.
 * 4. Logo and school-name lookups run only for entries the response left without one. See
 *    `voyagerLogos.ts` and `educationFetch.ts`.
 */

import type { ScrapeContext } from "#linkedin/scrape/contract.js";
import {
  extractVoyagerBio,
  extractVoyagerIdentity,
} from "#linkedin/scrape/fetchDetails/profileIdentity.js";
import {
  extractLocationFromApiResponse,
  extractProfileLocationFromEntities,
} from "#linkedin/scrape/fetchDetails/profileLocation.js";
import {
  collectIncludedEntities,
  collectVoyagerObjects,
  extractLivePageJsonBlocks,
  extractProfileUrn,
  type VoyagerEntity,
  voyagerFetch,
} from "#linkedin/scrape/fetchDetails/voyagerShared.js";
import type { SduiIdentity } from "#linkedin/scrape/sduiProfile.js";

const PROFILE_GRAPHQL_BY_VANITY = "voyagerIdentityDashProfiles.34ead06db82a2cc9a778fac97f69ad6a";
const FULL_PROFILE_DECORATION =
  "com.linkedin.voyager.dash.deco.identity.profile.FullProfileWithEntities-93";

function profileGraphqlPathByVanity(username: string): string {
  const variables = `(vanityName:${encodeURIComponent(username)})`;
  return `/voyager/api/graphql?includeWebMetadata=true&variables=${variables}&queryId=${PROFILE_GRAPHQL_BY_VANITY}`;
}

function dashProfilePath(memberIdentity: string): string {
  return (
    `/voyager/api/identity/dash/profiles?q=memberIdentity` +
    `&memberIdentity=${encodeURIComponent(memberIdentity)}` +
    `&decorationId=${FULL_PROFILE_DECORATION}`
  );
}

/** What the profile requests resolved. Every section reads from this one shared result. */
interface VoyagerProfile {
  bio: string | undefined;
  /** The `dash/profiles` response body. `null` when the request failed. */
  dash: VoyagerEntity | null;
  identity: SduiIdentity | null;
  /** The records of the `dash/profiles` response. Positions and educations live here. */
  included: VoyagerEntity[];
  location: string | undefined;
  /** From the page or from the profile record. `null` when neither names it. */
  profileUrn: string | null;
}

function decodedHandle(handle: string): string {
  try {
    return decodeURIComponent(handle);
  } catch {
    return handle;
  }
}

function profileEntitiesOf(response: VoyagerEntity | null): VoyagerEntity[] {
  return response ? collectVoyagerObjects(response) : [];
}

function identityOf(
  response: VoyagerEntity | null,
  handle: string,
  profileUrn: string | null,
): SduiIdentity | null {
  return response ? extractVoyagerIdentity(profileEntitiesOf(response), handle, profileUrn) : null;
}

async function loadVoyagerProfile(ctx: ScrapeContext): Promise<VoyagerProfile> {
  const handle = decodedHandle(ctx.handle);

  // Free sources first: the page often embeds the same records.
  const blocks = extractLivePageJsonBlocks(ctx);
  const pageEntities = collectVoyagerObjects(blocks);
  const pageIncluded = collectIncludedEntities(blocks);
  const pageUrn = extractProfileUrn(
    ctx,
    pageEntities.length > 0 ? pageEntities : pageIncluded,
    handle,
  );

  const dash = await voyagerFetch(ctx, dashProfilePath(handle));
  const included = dash ? collectIncludedEntities([dash]) : [];
  const profileUrn = pageUrn ?? (dash ? extractProfileUrn(ctx, included, handle) : null);

  let identity =
    extractVoyagerIdentity(pageEntities, handle, profileUrn) ??
    identityOf(dash, handle, profileUrn);
  const bio =
    extractVoyagerBio(pageEntities, handle, profileUrn) ??
    extractVoyagerBio(profileEntitiesOf(dash), handle, profileUrn);
  let location =
    extractLocationFromApiResponse(dash, profileUrn) ??
    extractProfileLocationFromEntities(pageEntities, handle, profileUrn);

  if (!bio && !location) {
    const graphql = await voyagerFetch(ctx, profileGraphqlPathByVanity(handle));
    identity ??= identityOf(graphql, handle, profileUrn);
    location = extractLocationFromApiResponse(graphql, profileUrn);
  }

  const bioLabel = bio ? `${bio.length}c` : "none";
  const locationLabel = location ?? "none";
  ctx.log.debug(
    `[linkedin][fetchDetails] profile ${handle}: identity=${identity ? "yes" : "none"}` +
      ` bio=${bioLabel} location=${locationLabel}`,
  );
  return { bio, dash, identity, included, location, profileUrn };
}

const EMPTY_PROFILE: VoyagerProfile = {
  bio: undefined,
  dash: null,
  identity: null,
  included: [],
  location: undefined,
  profileUrn: null,
};

/** Runs the request plan. A failure logs and returns an empty result, so a section can fall back. */
async function fetchVoyagerProfile(ctx: ScrapeContext): Promise<VoyagerProfile> {
  try {
    return await loadVoyagerProfile(ctx);
  } catch (error) {
    ctx.log.warn("[linkedin][fetchDetails] profile fetch failed", error);
    return EMPTY_PROFILE;
  }
}

export type { VoyagerProfile };
export { fetchVoyagerProfile };
