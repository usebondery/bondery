/**
 * Education. Voyager wins when it returns any entry. The page is the fallback, and it supplies
 * school logos Voyager did not.
 */

import { loadProfile, startSectionsLoad } from "#linkedin/scrape/context.js";
import type { SectionScraper } from "#linkedin/scrape/contract.js";
import type { EducationEntry } from "#linkedin/scrape/education.js";
import { fetchFullEducation } from "#linkedin/scrape/fetchDetails.js";
import { extractSduiEducation } from "#linkedin/scrape/sduiProfile.js";
import { keptPreferVoyager } from "#linkedin/scrape/sections/coverage.js";
import {
  matchedIds,
  type Presence,
  presenceFromProfileAnchors,
  settle,
} from "#linkedin/scrape/sections/shared.js";
import { S } from "#linkedin/scrape/selectors.js";

const EDUCATION_SELECTORS = [
  S.schoolAnchor,
  S.educationTopLevel,
  S.educationSectionHasId,
  S.educationId,
  S.educationAny,
] as const;

function logosBySchool(entries: EducationEntry[]): Map<string, string> {
  const byName = new Map<string, string>();
  for (const entry of entries) {
    if (entry.schoolLogoUrl && entry.schoolName) {
      byName.set(entry.schoolName.toLowerCase(), entry.schoolLogoUrl);
    }
  }
  return byName;
}

function applySchoolDomLogos(entries: EducationEntry[], sdui: EducationEntry[]): EducationEntry[] {
  const byName = logosBySchool(sdui);
  return entries.map((entry) => {
    if (entry.schoolLogoUrl) {
      return entry;
    }
    const url = byName.get(entry.schoolName.toLowerCase());
    return url ? { ...entry, schoolLogoUrl: url } : entry;
  });
}

const educationSection: SectionScraper<EducationEntry[]> = {
  dependsOn: [],
  id: "education",
  /**
   * Signal: the number of `a[href*="/school/"]` anchors inside the profile's `main`, not
   * counting anchors inside an `aside`.
   *
   * Every education entry links its school. The anchors do not depend on the `componentkey`
   * selectors that find the Education card. Sidebars link other members' schools, so they are
   * left out. On a loaded page zero anchors means no education: `absent`. A page without
   * `main` is not a loaded profile: `unknown`.
   */
  presence: (ctx): Presence => {
    const doc = ctx.doc.current();
    return presenceFromProfileAnchors(doc, S.schoolAnchor);
  },
  scrape: async (ctx) => {
    const startedAt = ctx.now();
    const loading = startSectionsLoad(ctx);
    const doc = ctx.doc.current();
    const domLogos = logosBySchool(extractSduiEducation(doc));

    let fetched: EducationEntry[] = [];
    try {
      fetched = await fetchFullEducation(ctx, await loadProfile(ctx), domLogos);
    } catch (error) {
      ctx.log.warn("[linkedin][scrape] education fetch failed", error);
    }
    await loading;

    const sdui = extractSduiEducation(doc);
    const entries = applySchoolDomLogos(fetched.length > 0 ? fetched : sdui, sdui);
    ctx.memo.coverage.push({
      dom: String(sdui.length),
      field: "education",
      kept: keptPreferVoyager(fetched.length, sdui.length),
      voyager: String(fetched.length),
    });

    return settle({
      ctx,
      found: entries.length > 0 ? entries : null,
      hits: matchedIds(doc, EDUCATION_SELECTORS),
      id: "education",
      presence: educationSection.presence(ctx),
      source: fetched.length > 0 ? "voyager" : "dom",
      startedAt,
    });
  },
};

export { educationSection };
