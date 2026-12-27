/**
 * Profile location parsing. Reads the Voyager `geoLocation` (inline name or a `*geo` reference to
 * a Geo record), falls back to `locationName`, and handles embedded page entities.
 */

import {
  buildEntityByUrn,
  collectIncludedEntities,
  nfcText,
  type VoyagerEntity,
} from "#linkedin/scrape/fetchDetails/voyagerShared.js";

const PRIVACY_PROFILE_OR_MINI_RE = /PrivacySettings|ProfileCard|MiniProfile/iu;
function buildGeoEntityMap(entities: VoyagerEntity[]): Map<string, VoyagerEntity> {
  const map = new Map<string, VoyagerEntity>();
  for (const e of entities) {
    const urn = e.entityUrn as string | undefined;
    const type = e.$type as string | undefined;
    if (urn && type?.includes("Geo")) {
      map.set(urn, e);
    }
  }
  return map;
}

function resolveGeoDisplayName(
  geoEntity: VoyagerEntity,
  geoByUrn: Map<string, VoyagerEntity>,
): string | undefined {
  const localized = (geoEntity.defaultLocalizedName ??
    geoEntity.defaultLocalizedNameWithoutCountryName ??
    geoEntity.name) as string | undefined;
  if (localized?.trim()) {
    return localized.trim();
  }

  const cityPart = (geoEntity.defaultLocalizedNameWithoutCountryName as string | undefined)?.trim();
  const countryUrn = geoEntity["*country"] as string | undefined;
  if (countryUrn) {
    const country = geoByUrn.get(countryUrn);
    const countryName = (country?.defaultLocalizedName ?? country?.name) as string | undefined;
    if (cityPart && countryName?.trim()) {
      return `${cityPart}, ${countryName.trim()}`;
    }
    if (countryName?.trim()) {
      return countryName.trim();
    }
  }

  // Country-only geo (URN query sometimes returns just ISO with no localized name)
  const iso = (geoEntity.countryISOCode as string | undefined)?.trim();
  if (iso && !cityPart) {
    return undefined;
  }

  return undefined;
}

function extractProfileLocationFromEntities(
  entities: VoyagerEntity[],
  username: string,
  profileUrn: string | null,
): string | undefined {
  const entityByUrn = buildEntityByUrn(entities);

  for (const e of entities) {
    const type = e.$type as string | undefined;
    if (!type?.includes("identity.profile.Profile")) {
      continue;
    }
    if (PRIVACY_PROFILE_OR_MINI_RE.test(type)) {
      continue;
    }

    const pubId = nfcText(e.publicIdentifier) ?? nfcText(e.vanityName);
    const entityUrn = typeof e.entityUrn === "string" ? e.entityUrn : undefined;
    const matchesUser =
      pubId === nfcText(username) || (Boolean(profileUrn) && entityUrn === profileUrn);
    if (!matchesUser) {
      continue;
    }

    const loc = resolveLocationFromProfileEntity(e, entityByUrn);
    if (loc) {
      return loc;
    }
  }

  return undefined;
}

function resolveGeoFromProfileEntity(
  profile: VoyagerEntity,
  entityByUrn: Map<string, VoyagerEntity>,
): string | undefined {
  const geoByUrn = buildGeoEntityMap([...entityByUrn.values()]);
  const { geoLocation } = profile;
  if (!geoLocation) {
    return undefined;
  }

  const localized = (geoLocation.defaultLocalizedName ??
    geoLocation.defaultLocalizedNameWithoutCountryName) as string | undefined;
  if (localized?.trim()) {
    return localized.trim();
  }

  const geoUrn = (geoLocation["*geo"] ?? geoLocation.geoUrn) as string | undefined;
  if (!geoUrn) {
    return undefined;
  }

  const geoEntity = geoByUrn.get(geoUrn) ?? entityByUrn.get(geoUrn);
  if (!geoEntity) {
    return undefined;
  }

  return resolveGeoDisplayName(geoEntity, geoByUrn);
}

/** `geoLocation` first. `locationName` (a plain string on the profile record) when it gives nothing. */
function resolveLocationFromProfileEntity(
  profile: VoyagerEntity,
  entityByUrn: Map<string, VoyagerEntity>,
): string | undefined {
  const fromGeo = resolveGeoFromProfileEntity(profile, entityByUrn);
  if (fromGeo) {
    return fromGeo;
  }
  const named = typeof profile.locationName === "string" ? profile.locationName.trim() : "";
  return named || undefined;
}

function extractLocationFromApiResponse(
  response: VoyagerEntity | null,
  profileUrn: string | null,
): string | undefined {
  if (!response) {
    return undefined;
  }

  const entities = collectIncludedEntities([response]);
  const entityByUrn = buildEntityByUrn(entities);

  for (const e of entities) {
    const type = e.$type as string | undefined;
    if (!type?.includes("identity.profile.Profile")) {
      continue;
    }
    if (PRIVACY_PROFILE_OR_MINI_RE.test(type)) {
      continue;
    }
    if (profileUrn && e.entityUrn !== profileUrn) {
      continue;
    }

    const loc = resolveLocationFromProfileEntity(e, entityByUrn);
    if (loc) {
      return loc;
    }
  }

  // Last resort within this response: first profile entity that has geo
  for (const e of entities) {
    const type = e.$type as string | undefined;
    if (!type?.includes("identity.profile.Profile")) {
      continue;
    }
    if (PRIVACY_PROFILE_OR_MINI_RE.test(type)) {
      continue;
    }

    const loc = resolveLocationFromProfileEntity(e, entityByUrn);
    if (loc) {
      return loc;
    }
  }

  return undefined;
}

export { extractLocationFromApiResponse, extractProfileLocationFromEntities };
