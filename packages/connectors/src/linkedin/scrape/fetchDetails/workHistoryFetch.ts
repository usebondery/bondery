/**
 * Work history fetching via Voyager dash API with logo enrichment.
 */

import type { ScrapeContext } from "#linkedin/scrape/contract.js";
import {
  enrichWorkEntriesWithLogos,
  extractLogoUrlFromVoyagerImage,
} from "#linkedin/scrape/fetchDetails/voyagerLogos.js";
import type { VoyagerProfile } from "#linkedin/scrape/fetchDetails/voyagerProfile.js";
import {
  collectIncludedEntities,
  extractDates,
  extractLivePageJsonBlocks,
  logEntityTypes,
  resolveEmploymentType,
  type VoyagerEntity,
  voyagerFetch,
} from "#linkedin/scrape/fetchDetails/voyagerShared.js";
import type { WorkEntry } from "#linkedin/scrape/workExperience.js";
import { nonEmpty } from "#shared/text.js";

const COLLECTION_WORD_RE = /collection/iu;
const POSITION_WORD_RE = /position/iu;
const GROUP_WORD_RE = /group/iu;
const POSITION_GROUP_WORD_RE = /positiongroup/iu;
const EXPERIENCE_WORD_RE = /experience/iu;
function mapPositionEntity(
  ctx: ScrapeContext,
  pos: VoyagerEntity,
  employmentTypeByUrn?: Map<string, string>,
): WorkEntry | null {
  const title = (pos.title ?? "") as string;
  const companyName = (pos.companyName ?? pos.subtitle ?? "") as string;
  if (!title && !companyName) {
    return null;
  }

  const { startDate, endDate } = extractDates(pos);
  const locationName = (pos.locationName ?? pos.geoLocationName ?? pos.caption) as
    | string
    | undefined;
  const description = (pos.description ?? "") as string | undefined;

  // Employment type: resolve via the entity map first, then named fallback
  const empTypeUrn = pos.employmentTypeUrn as string | undefined;
  if (empTypeUrn) {
    ctx.log.debug(`[linkedin][fetchDetails] Raw employmentTypeUrn: ${empTypeUrn}`);
  }
  const employmentType = empTypeUrn
    ? resolveEmploymentType(empTypeUrn, employmentTypeByUrn)
    : undefined;

  // Company LinkedIn identifier — try various Voyager patterns
  let companyLinkedinId: string | undefined;
  const { company } = pos;
  const miniCompany = company?.miniCompany ?? pos.miniCompany;
  const universalName = miniCompany?.universalName as string | undefined;
  if (universalName) {
    companyLinkedinId = universalName;
  } else {
    // Fall back to companyUrn → extract numeric ID
    const companyUrn = pos.companyUrn as string | undefined;
    if (companyUrn) {
      companyLinkedinId = companyUrn.split(":").pop();
    }
  }

  // Company logo — try nested logo / vectorImage structures
  let companyLogoUrl: string | undefined;
  const logo = company?.logo ?? miniCompany?.logo ?? pos.companyLogo;
  if (logo) {
    companyLogoUrl = extractLogoUrlFromVoyagerImage(logo);
  }

  // Preserve companyUrn so we can batch-fetch logos later.
  // LinkedIn sometimes uses *company (a star-prefixed URN reference) instead of companyUrn.
  const companyUrn = (pos.companyUrn ?? pos["*company"]) as string | undefined;

  return {
    companyName,
    title,
    ...(companyLinkedinId ? { companyLinkedinId } : {}),
    ...(companyLogoUrl ? { companyLogoUrl } : {}),
    ...(companyUrn ? { companyUrn } : {}),
    endDate,
    startDate,
    ...(employmentType ? { employmentType } : {}),
    description: nonEmpty(description),
    location: locationName ?? undefined,
  };
}

/**
 * LinkedIn's dash API returns `PositionGroup` entities, where each group
 * represents a company and contains nested positions. This function:
 *
 * 1. Looks for individual Position entities (if LinkedIn includes them)
 * 2. Falls back to extracting positions from PositionGroup wrappers
 * 3. Uses `data.elements` → `profilePositionInPositionGroup.*profilePosition`
 *    references to resolve nested positions from the `included` array
 */
function extractPositionsFromApiResponse(
  ctx: ScrapeContext,
  apiEntities: VoyagerEntity[],
  rawResponse: VoyagerEntity,
): WorkEntry[] {
  const employmentTypeByUrn = employmentTypesByUrn(ctx, apiEntities);

  // First: check if there are flat Position entities directly
  const flatPositions = apiEntities.filter(isFlatPositionEntity);
  if (flatPositions.length > 0) {
    ctx.log.debug(`[linkedin][fetchDetails] Found ${flatPositions.length} flat Position entities`);
    ctx.log.debug(
      "[linkedin][fetchDetails] Sample flat position:",
      JSON.stringify(flatPositions[0], null, 2),
    );
    return flatPositions
      .map((pos) => mapPositionEntity(ctx, pos, employmentTypeByUrn))
      .filter((e): e is WorkEntry => e !== null);
  }

  // Second: handle PositionGroup entities
  const positionGroups = apiEntities.filter((e) => {
    const t = e.$type as string | undefined;
    return t !== null && t !== undefined && POSITION_GROUP_WORD_RE.test(t);
  });
  ctx.log.debug(`[linkedin][fetchDetails] Found ${positionGroups.length} PositionGroup entities`);
  if (positionGroups.length > 0) {
    ctx.log.debug(
      "[linkedin][fetchDetails] Sample PositionGroup:",
      JSON.stringify(positionGroups[0], null, 2),
    );
  }

  const entityByUrn = indexEntitiesByReference(apiEntities);
  const allEntries = positionGroups.flatMap((group) =>
    entriesOfPositionGroup(ctx, group, entityByUrn, employmentTypeByUrn),
  );

  // Third: also check data.elements for positions in case they're at the top level
  const dataElements = rawResponse.data?.elements;
  if (dataElements && allEntries.length === 0) {
    logDataElements(ctx, dataElements);
  }

  return allEntries;
}

/**
 * A URN → name map from the fsd_employmentType entities in the response.
 * They look like: { entityUrn: "urn:li:fsd_employmentType:12", name: "Full-time", ... }
 */
function employmentTypesByUrn(ctx: ScrapeContext, entities: VoyagerEntity[]): Map<string, string> {
  const employmentTypeByUrn = new Map<string, string>();
  for (const e of entities) {
    const urn = e.entityUrn as string | undefined;
    const name = e.name as string | undefined;
    if (urn?.includes("fsd_employmentType") && name) {
      employmentTypeByUrn.set(urn, name);
      ctx.log.debug(`[linkedin][fetchDetails] Found employment type entity: ${urn} → ${name}`);
    }
  }
  return employmentTypeByUrn;
}

/** True for a single Position record, not a group or a collection of them. */
function isFlatPositionEntity(entity: VoyagerEntity): boolean {
  const t = entity.$type as string | undefined;
  return (
    t !== null &&
    t !== undefined &&
    POSITION_WORD_RE.test(t) &&
    !GROUP_WORD_RE.test(t) &&
    !COLLECTION_WORD_RE.test(t)
  );
}

/**
 * Indexes entities by `entityUrn`, then by `$id` (some Voyager responses use `$id` references).
 * An `$id` wins over an `entityUrn` that has the same value.
 */
function indexEntitiesByReference(entities: VoyagerEntity[]): Map<string, VoyagerEntity> {
  const entityByUrn = new Map<string, VoyagerEntity>();
  for (const e of entities) {
    const urn = e.entityUrn as string | undefined;
    if (urn) {
      entityByUrn.set(urn, e);
    }
  }
  for (const e of entities) {
    const id = e.$id as string | undefined;
    if (id) {
      entityByUrn.set(id, e);
    }
  }
  return entityByUrn;
}

/**
 * The work entries of one PositionGroup. A group has a company name and nested positions. A
 * group without nested positions can be a single-position group, so it maps directly.
 */
function entriesOfPositionGroup(
  ctx: ScrapeContext,
  group: VoyagerEntity,
  entityByUrn: Map<string, VoyagerEntity>,
  employmentTypeByUrn: Map<string, string>,
): WorkEntry[] {
  const groupCompanyName = (group.name ?? group.companyName ?? "") as string;
  const nestedPositions = extractNestedPositions(ctx, group, entityByUrn);

  if (nestedPositions.length === 0) {
    const entry = mapPositionEntity(ctx, group, employmentTypeByUrn);
    return entry ? [entry] : [];
  }

  const entries: WorkEntry[] = [];
  for (const pos of nestedPositions) {
    const entry = mapPositionEntity(ctx, pos, employmentTypeByUrn);
    if (entry) {
      // If the nested position doesn't have a company name, inherit from group
      if (!entry.companyName && groupCompanyName) {
        entry.companyName = groupCompanyName;
      }
      entries.push(entry);
    }
  }
  return entries;
}

function logDataElements(ctx: ScrapeContext, dataElements: VoyagerEntity[]): void {
  ctx.log.debug(`[linkedin][fetchDetails] Checking data.elements (${dataElements.length} items)`);
  for (const el of dataElements) {
    ctx.log.debug(
      "[linkedin][fetchDetails] data.element keys:",
      Object.keys(el),
      "$type:",
      el.$type,
    );
  }
}

/**
 * Extracts nested position entities from a PositionGroup.
 * LinkedIn uses several patterns for nesting:
 *   - `profilePositionInPositionGroup.elements[]` (inline objects)
 *   - `*profilePositionInPositionGroup` (URN references to included array)
 *   - `positions` / `profilePositions` (direct array)
 */
function extractNestedPositions(
  ctx: ScrapeContext,
  group: VoyagerEntity,
  entityByUrn: Map<string, VoyagerEntity>,
): VoyagerEntity[] {
  const positions: VoyagerEntity[] = [];

  // Pattern 1: inline elements
  for (const key of Object.keys(group)) {
    if (POSITION_WORD_RE.test(key) && !key.startsWith("$") && !key.startsWith("*")) {
      const val = group[key];

      // Could be an array of positions
      if (Array.isArray(val)) {
        for (const item of val) {
          if (item && typeof item === "object") {
            positions.push(item as VoyagerEntity);
          }
        }
        continue;
      }

      // Could be an object with .elements[] or .paging.elements[]
      if (val && typeof val === "object") {
        const obj = val as VoyagerEntity;
        const elements = obj.elements ?? obj.paging?.elements;
        if (Array.isArray(elements)) {
          for (const item of elements) {
            if (item && typeof item === "object") {
              positions.push(item);
            }
          }
          continue;
        }

        // Could be a single nested position object with a profilePosition
        const profilePos = obj.profilePosition;
        if (profilePos) {
          positions.push(profilePos);
        }
      }
    }
  }

  // Pattern 2: URN references (keys starting with *)
  for (const key of Object.keys(group)) {
    if (key.startsWith("*") && POSITION_WORD_RE.test(key)) {
      const refs = group[key];
      const urnList = Array.isArray(refs) ? refs : [refs];
      for (const ref of urnList) {
        if (typeof ref === "string") {
          const resolved = entityByUrn.get(ref);
          if (resolved) {
            // The resolved entity might itself contain nested positions
            const profilePos = resolved.profilePosition;
            if (profilePos) {
              positions.push(profilePos);
            } else {
              positions.push(resolved);
            }
          }
        }
      }
    }
  }

  if (positions.length > 0) {
    const [first] = positions;
    if (first) {
      ctx.log.debug(
        `[linkedin][fetchDetails] Extracted ${positions.length} nested positions from group`,
        "keys of first:",
        Object.keys(first),
      );
    }
  }

  return positions;
}

/**
 * The separate position list. Used only when `dash/profiles` inlined no position (plan section
 * 2.6). `count=100` overrides LinkedIn's default page size of about 5.
 */
function positionsPath(profileUrn: string): string {
  return `/voyager/api/identity/dash/profilePositions?q=viewee&profileUrn=${encodeURIComponent(profileUrn)}&count=100`;
}

/** Position records that sit on the live page itself (embedded `<code>` JSON). */
function positionsFromPage(ctx: ScrapeContext): {
  entries: WorkEntry[];
  entities: VoyagerEntity[];
} {
  const entities = collectIncludedEntities(extractLivePageJsonBlocks(ctx));
  logEntityTypes(ctx, entities, "live page");

  const positionEntities = entities.filter((e) => {
    const t = e.$type as string | undefined;
    return (
      t !== null &&
      t !== undefined &&
      (POSITION_WORD_RE.test(t) || EXPERIENCE_WORD_RE.test(t)) &&
      // Exclude group/collection wrappers
      !GROUP_WORD_RE.test(t) &&
      !COLLECTION_WORD_RE.test(t)
    );
  });
  ctx.log.debug(
    `[linkedin][fetchDetails] Live page position entities (fallback): ${positionEntities.length}`,
  );

  const employmentTypeByUrn = new Map<string, string>();
  for (const e of entities) {
    const urn = e.entityUrn as string | undefined;
    const name = e.name as string | undefined;
    if (urn?.includes("fsd_employmentType") && name) {
      employmentTypeByUrn.set(urn, name);
    }
  }
  const entries = positionEntities
    .map((pos) => mapPositionEntity(ctx, pos, employmentTypeByUrn))
    .filter((e): e is WorkEntry => e !== null);
  return { entities, entries };
}

/**
 * Resolves the full work history of a profile, in this order:
 *
 * 1. The positions inlined in the `dash/profiles` response. No extra request.
 * 2. The `profilePositions` list, only when step 1 found none and the profile URN is known.
 * 3. The positions embedded in the live page.
 *
 * Then it adds logos: the page's own, the response's, and last a lookup per company still
 * without one. Returns `[]` when every source is empty, so the caller can read the page DOM.
 */
export async function fetchFullWorkHistory(
  ctx: ScrapeContext,
  profile: VoyagerProfile,
  domLogos?: Map<string, string>,
): Promise<WorkEntry[]> {
  const inline = extractPositionsFromApiResponse(ctx, profile.included, profile.dash ?? {});
  if (inline.length > 0) {
    ctx.log.debug(`[linkedin][fetchDetails] ${inline.length} positions inlined in dash/profiles`);
    return enrichWorkEntriesWithLogos(ctx, inline, profile.included, domLogos);
  }

  if (profile.profileUrn) {
    const path = positionsPath(profile.profileUrn);
    const data = await voyagerFetch(ctx, path);
    if (data) {
      const apiEntities = collectIncludedEntities([data]);
      logEntityTypes(ctx, apiEntities, "work API (positions)");
      const entries = extractPositionsFromApiResponse(ctx, apiEntities, data);
      if (entries.length > 0) {
        return enrichWorkEntriesWithLogos(ctx, entries, apiEntities, domLogos);
      }
    }
  } else {
    ctx.log.warn("[linkedin][fetchDetails] No profileUrn — cannot call profilePositions");
  }

  const page = positionsFromPage(ctx);
  if (page.entries.length > 0) {
    ctx.log.debug(
      `[linkedin][fetchDetails] Parsed ${page.entries.length} work entries from live page (fallback)`,
    );
    return enrichWorkEntriesWithLogos(ctx, page.entries, page.entities, domLogos);
  }

  ctx.log.warn(`[linkedin][fetchDetails] All work history sources failed for ${ctx.handle}`);
  return [];
}
