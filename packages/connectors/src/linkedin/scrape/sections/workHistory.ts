/**
 * Work history. Voyager wins when it returns any entry. The page is the fallback, and it
 * supplies company logos Voyager did not.
 */

import { loadProfile, startSectionsLoad } from "#linkedin/scrape/context.js";
import type { SectionScraper } from "#linkedin/scrape/contract.js";
import { fetchFullWorkHistory } from "#linkedin/scrape/fetchDetails.js";
import { extractSduiWorkHistory } from "#linkedin/scrape/sduiProfile.js";
import { keptPreferVoyager } from "#linkedin/scrape/sections/coverage.js";
import {
  matchedIds,
  type Presence,
  presenceFromProfileAnchors,
  settle,
} from "#linkedin/scrape/sections/shared.js";
import { S } from "#linkedin/scrape/selectors.js";
import type { WorkEntry } from "#linkedin/scrape/workExperience.js";

const WORK_SELECTORS = [
  S.companyAnchor,
  S.experienceTopLevel,
  S.experienceSectionHasId,
  S.experienceId,
  S.experienceAny,
  S.experienceItem,
] as const;

function logosByCompany(entries: WorkEntry[]): Map<string, string> {
  const byName = new Map<string, string>();
  for (const entry of entries) {
    if (entry.companyLogoUrl && entry.companyName) {
      byName.set(entry.companyName.toLowerCase(), entry.companyLogoUrl);
    }
  }
  return byName;
}

function applyCompanyDomLogos(entries: WorkEntry[], sdui: WorkEntry[]): WorkEntry[] {
  const byName = logosByCompany(sdui);
  return entries.map((entry) => {
    if (entry.companyLogoUrl) {
      return entry;
    }
    const url = byName.get(entry.companyName.toLowerCase());
    return url ? { ...entry, companyLogoUrl: url } : entry;
  });
}

const workHistorySection: SectionScraper<WorkEntry[]> = {
  dependsOn: [],
  id: "workHistory",
  /**
   * Signal: the number of `a[href*="/company/"]` anchors inside the profile's `main`, not
   * counting anchors inside an `aside`.
   *
   * Every position links its company. The anchors do not depend on the `componentkey`
   * selectors the extractor uses to find the Experience card, so they survive a change to those.
   * Sidebars ("People also viewed") link other members' companies, so they are left out. On a
   * loaded page zero anchors means no work history: `absent`. A page without `main` is not a
   * loaded profile: `unknown`.
   */
  presence: (ctx): Presence => {
    const doc = ctx.doc.current();
    return presenceFromProfileAnchors(doc, S.companyAnchor);
  },
  scrape: async (ctx) => {
    const startedAt = ctx.now();
    const loading = startSectionsLoad(ctx);
    const doc = ctx.doc.current();
    const domLogos = logosByCompany(extractSduiWorkHistory(doc));

    let fetched: WorkEntry[] = [];
    try {
      fetched = await fetchFullWorkHistory(ctx, await loadProfile(ctx), domLogos);
    } catch (error) {
      ctx.log.warn("[linkedin][scrape] work history fetch failed", error);
    }
    await loading;

    const sdui = extractSduiWorkHistory(doc);
    const entries = applyCompanyDomLogos(fetched.length > 0 ? fetched : sdui, sdui);
    ctx.memo.coverage.push({
      dom: String(sdui.length),
      field: "work",
      kept: keptPreferVoyager(fetched.length, sdui.length),
      voyager: String(fetched.length),
    });

    return settle({
      ctx,
      found: entries.length > 0 ? entries : null,
      hits: matchedIds(doc, WORK_SELECTORS),
      id: "workHistory",
      presence: workHistorySection.presence(ctx),
      source: fetched.length > 0 ? "voyager" : "dom",
      startedAt,
    });
  },
};

export { workHistorySection };
