/**
 * Education history fetching via Voyager dash API with school logo enrichment.
 */

import type { ScrapeContext } from "#linkedin/scrape/contract.js";
import type { EducationEntry } from "#linkedin/scrape/education.js";
import {
  extractLogosFromIncluded,
  extractLogoUrlFromVoyagerImage,
  fetchCompanyLogo,
} from "#linkedin/scrape/fetchDetails/voyagerLogos.js";
import type { VoyagerProfile } from "#linkedin/scrape/fetchDetails/voyagerProfile.js";
import {
  collectIncludedEntities,
  extractDates,
  extractLivePageJsonBlocks,
  type VoyagerEntity,
  voyagerFetch,
} from "#linkedin/scrape/fetchDetails/voyagerShared.js";
import { nonEmpty } from "#shared/text.js";

const EDUCATION_WORD_RE = /education/iu;
const SCHOOL_WORD_RE = /school/iu;
const COLLECTION_WORD_RE = /collection/iu;
const SETTING_WORD_RE = /setting/iu;
/**
 * Resolves a school name from a schoolUrn or companyUrn via the Voyager API.
 * Returns the school name string or null if resolution fails.
 */
async function resolveSchoolName(ctx: ScrapeContext, edu: VoyagerEntity): Promise<string | null> {
  // Try companyUrn first — schools are also company entities on LinkedIn
  const companyUrn = edu.companyUrn as string | undefined;
  if (companyUrn) {
    const companyId = companyUrn.split(":").pop();
    if (companyId) {
      // Fetch the company mini-profile which includes the name
      const data = await voyagerFetch(
        ctx,
        `/voyager/api/identity/dash/companies?q=universalName&universalName=${companyId}`,
      );
      if (data) {
        const included = data.included ?? [];
        for (const item of included) {
          const name = (item.name ?? item.companyName) as string | undefined;
          if (name) {
            ctx.log.debug(`[linkedin][fetchDetails] Resolved school name from companyUrn: ${name}`);
            return name;
          }
        }
        // Check elements too
        const elements = data.data?.elements ?? data.elements;
        if (elements) {
          for (const el of elements) {
            const name = (el.name ?? el.companyName) as string | undefined;
            if (name) {
              ctx.log.debug(
                `[linkedin][fetchDetails] Resolved school name from company elements: ${name}`,
              );
              return name;
            }
          }
        }
      }
    }
  }

  // Try schoolUrn with a simpler endpoint
  const schoolUrn = edu.schoolUrn as string | undefined;
  if (schoolUrn) {
    const schoolId = schoolUrn.split(":").pop();
    if (schoolId) {
      // Try fetching school as a company (schools are companies on LinkedIn)
      const data = await voyagerFetch(
        ctx,
        `/voyager/api/identity/dash/companies?q=universalName&universalName=${schoolId}`,
      );
      if (data) {
        const included = data.included ?? [];
        for (const item of included) {
          const name = (item.name ?? item.schoolName ?? item.companyName) as string | undefined;
          if (name) {
            ctx.log.debug(
              `[linkedin][fetchDetails] Resolved school name from schoolUrn via companies: ${name}`,
            );
            return name;
          }
        }
      }
    }
  }

  return null;
}

/** The first value of a `multiLocale*` map, or `undefined` when the map is absent or null. */
function firstLocalizedValue(map: unknown): string | undefined {
  const values = map ? Object.values(map as Record<string, string>) : [];
  return values[0];
}

/**
 * The school name in the entity itself. `schoolName` can be null in the dash API, so this falls
 * back to the localized name, the nested school and the subtitle. Returns `""` when none is set.
 */
function embeddedSchoolName(edu: VoyagerEntity): string {
  return (edu.schoolName ??
    firstLocalizedValue(edu.multiLocaleSchoolName) ??
    edu.school?.name ??
    edu.subtitle ??
    "") as string;
}

/** "Degree, Field of study", or `undefined` when the entity has neither. */
function degreeLabelOf(edu: VoyagerEntity): string | undefined {
  const degreeName = (edu.degreeName ?? firstLocalizedValue(edu.multiLocaleDegreeName)) as
    | string
    | undefined;
  const fieldOfStudy = (edu.fieldOfStudy ?? firstLocalizedValue(edu.multiLocaleFieldOfStudy)) as
    | string
    | undefined;
  return [degreeName, fieldOfStudy].filter(Boolean).join(", ") || undefined;
}

/** The nested school record of an education, if the response carries one. */
function miniSchoolOf(edu: VoyagerEntity): VoyagerEntity | undefined {
  return edu.school?.miniSchool ?? edu.miniSchool;
}

/**
 * The id that maps to the school's LinkedIn page. The universal name wins. Otherwise prefer the
 * companyUrn / miniSchool.entityUrn over schoolUrn: LinkedIn schools are also company entities,
 * and the fsd_company URN id maps to a /company/ URL that is reliably accessible, whereas
 * urn:li:school ids may point to a different (sometimes inaccessible) /school/ namespace.
 */
function schoolLinkedinIdOf(edu: VoyagerEntity): string | undefined {
  const miniSchool = miniSchoolOf(edu);
  const schoolUniversalName = miniSchool?.universalName as string | undefined;
  if (schoolUniversalName) {
    return schoolUniversalName;
  }
  const companyUrn = (edu.companyUrn ?? miniSchool?.entityUrn) as string | undefined;
  const schoolUrn = edu.schoolUrn as string | undefined;
  const urn = companyUrn ?? schoolUrn;
  return urn ? urn.split(":").pop() : undefined;
}

/**
 * A school logo inside the entity's own school / miniSchool objects. The API often embeds logo
 * data there (the same Voyager image structure as company logos), which saves a network request.
 */
function embeddedSchoolLogo(edu: VoyagerEntity): string | undefined {
  for (const obj of [miniSchoolOf(edu), edu.school, edu]) {
    if (!obj) {
      continue;
    }
    for (const key of ["logo", "companyLogo", "logoV2", "logoResolutionResult"]) {
      const logoData = obj[key] as VoyagerEntity | undefined;
      const url = logoData ? extractLogoUrlFromVoyagerImage(logoData) : undefined;
      if (url) {
        return url;
      }
    }
  }
  return undefined;
}

/** A logo from the response's own record of the school, keyed by URN. */
function recordedSchoolLogo(
  edu: VoyagerEntity,
  logosByUrn: Map<string, string>,
): string | undefined {
  for (const urn of [edu.schoolUrn, edu.companyUrn, miniSchoolOf(edu)?.entityUrn]) {
    const fromRecord = typeof urn === "string" ? logosByUrn.get(urn) : undefined;
    if (fromRecord) {
      return fromRecord;
    }
  }
  return undefined;
}

async function mapEducationEntityAsync(
  ctx: ScrapeContext,
  edu: VoyagerEntity,
  logosByUrn: Map<string, string>,
): Promise<EducationEntry | null> {
  // If the entity has no school name, try to resolve it from the schoolUrn.
  let schoolName = embeddedSchoolName(edu);
  if (!schoolName) {
    schoolName = (await resolveSchoolName(ctx, edu)) ?? "";
  }
  if (!schoolName) {
    return null;
  }

  const description = (edu.description ?? edu.activities) as string | undefined;
  const { startDate, endDate } = extractDates(edu);
  const schoolLogoUrl = embeddedSchoolLogo(edu) ?? recordedSchoolLogo(edu, logosByUrn);

  return {
    schoolLinkedinId: schoolLinkedinIdOf(edu),
    schoolName,
    ...(schoolLogoUrl ? { schoolLogoUrl } : {}),
    degree: degreeLabelOf(edu),
    description: nonEmpty(description),
    endDate,
    startDate,
  };
}

/**
 * Enriches education entries with school logo URLs.
 *
 * Batch-fetches logos via the Voyager companies API for entries whose logo
 * was not embedded in the API response (i.e. `schoolLogoUrl` is still undefined).
 * Uses the same `fetchCompanyLogo` helper as work-entry enrichment so the
 * lookup strategy (universalName slug → entityUrn → numeric ID) is consistent.
 */
async function enrichEducationWithLogos(
  ctx: ScrapeContext,
  entries: EducationEntry[],
  domLogos?: Map<string, string>,
): Promise<EducationEntry[]> {
  const withDomLogos =
    domLogos && domLogos.size > 0
      ? entries.map((entry) => {
          if (entry.schoolLogoUrl) {
            return entry;
          }
          const url = domLogos.get(entry.schoolName.toLowerCase());
          return url ? { ...entry, schoolLogoUrl: url } : entry;
        })
      : entries;

  // Collect distinct IDs that still need logos (deduplicated)
  const seenIds = new Set<string>();
  const tasks: string[] = [];
  for (const entry of withDomLogos) {
    if (entry.schoolLogoUrl || !entry.schoolLinkedinId) {
      continue;
    }
    if (seenIds.has(entry.schoolLinkedinId)) {
      continue;
    }
    seenIds.add(entry.schoolLinkedinId);
    tasks.push(entry.schoolLinkedinId);
  }

  if (ctx.skipNetworkLogos || tasks.length === 0) {
    return withDomLogos;
  }

  ctx.log.debug(`[linkedin][fetchDetails] Fetching logos for ${tasks.length} school(s):`, tasks);

  const idToLogo = new Map<string, string>();
  await Promise.all(
    tasks.map(async (schoolId) => {
      try {
        const logoUrl = await fetchCompanyLogo(ctx, undefined, schoolId);
        if (logoUrl) {
          idToLogo.set(schoolId, logoUrl);
        }
      } catch {
        /* ignore individual logo fetch failures */
      }
    }),
  );

  const withNetworkLogos: EducationEntry[] = [];
  for (const entry of withDomLogos) {
    if (entry.schoolLogoUrl || !entry.schoolLinkedinId) {
      withNetworkLogos.push(entry);
      continue;
    }
    const url = idToLogo.get(entry.schoolLinkedinId);
    withNetworkLogos.push(url ? { ...entry, schoolLogoUrl: url } : entry);
  }
  return withNetworkLogos;
}

/**
 * The education records of `entities`. A `dash/profiles` response also holds school records
 * (organizations that an education points to), which are not educations: `strict` keeps only
 * types that name an education. The live page's older shapes may name a school instead.
 */
function educationEntitiesOf(entities: VoyagerEntity[], strict: boolean): VoyagerEntity[] {
  return entities.filter((entity) => {
    const t = entity.$type as string | undefined;
    return (
      t !== null &&
      t !== undefined &&
      (EDUCATION_WORD_RE.test(t) || (!strict && SCHOOL_WORD_RE.test(t))) &&
      !COLLECTION_WORD_RE.test(t) &&
      !SETTING_WORD_RE.test(t)
    );
  });
}

async function mapEducationEntities(
  ctx: ScrapeContext,
  entities: VoyagerEntity[],
  logosByUrn: Map<string, string>,
): Promise<EducationEntry[]> {
  const mapped = await Promise.all(
    entities.map((edu) => mapEducationEntityAsync(ctx, edu, logosByUrn)),
  );
  return mapped.filter((e): e is EducationEntry => e !== null);
}

/**
 * Resolves the full education history of a profile, in this order:
 *
 * 1. The educations inlined in the `dash/profiles` response. There is no separate education
 *    request: the inlined set equals what that request returned (plan section 2.6).
 * 2. The educations embedded in the live page.
 *
 * Then it adds logos: the response's own, the page's, and last a lookup per school still without
 * one. Returns `[]` when both sources are empty, so the caller can read the page DOM.
 */
export async function fetchFullEducation(
  ctx: ScrapeContext,
  profile: VoyagerProfile,
  domLogos?: Map<string, string>,
): Promise<EducationEntry[]> {
  const inline = educationEntitiesOf(profile.included, true);
  ctx.log.debug(
    `[linkedin][fetchDetails] Education entities inlined in dash/profiles: ${inline.length}`,
  );
  if (inline.length > 0) {
    const entries = await mapEducationEntities(
      ctx,
      inline,
      extractLogosFromIncluded(profile.included),
    );
    if (entries.length > 0) {
      return enrichEducationWithLogos(ctx, entries, domLogos);
    }
  }

  const pageEntities = collectIncludedEntities(extractLivePageJsonBlocks(ctx));
  const fromPage = educationEntitiesOf(pageEntities, false);
  ctx.log.debug(
    `[linkedin][fetchDetails] Live page education entities (fallback): ${fromPage.length}`,
  );
  if (fromPage.length > 0) {
    const entries = await mapEducationEntities(
      ctx,
      fromPage,
      extractLogosFromIncluded(pageEntities),
    );
    if (entries.length > 0) {
      return enrichEducationWithLogos(ctx, entries, domLogos);
    }
  }

  ctx.log.warn(`[linkedin][fetchDetails] All education history sources failed for ${ctx.handle}`);
  return [];
}
