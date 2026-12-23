/**
 * The extension's entry point: scrape one profile and return the wire payload.
 * The work is in `scrapeSections`. This adapter keeps the call shape the extension already uses.
 */

import { createScrapeContext } from "#linkedin/scrape/context.js";
import type { ScrapedLinkedInProfile } from "#linkedin/scrape/contract.js";
import { scrapeSections } from "#linkedin/scrape/orchestrator.js";
import { getTopcard } from "#linkedin/scrape/sduiProfile.js";
import type { LinkedInHost } from "#linkedin/scrape/transport/types.js";

/** Per-call choices. Everything the page and the network provide comes from the host instead. */
interface ScrapeOptions {
  skipNetworkLogos?: boolean;
}

/**
 * Scrapes the profile the host's document shows.
 *
 * The Voyager dump belongs to this call: the context builds it from `host.debug`, so no state
 * outlives the scrape. Callers that need per-section results call `scrapeSections` instead.
 */
async function scrapeLinkedInProfile(
  host: LinkedInHost,
  handle: string,
  options: ScrapeOptions = {},
): Promise<ScrapedLinkedInProfile> {
  const ctx = createScrapeContext(host, handle, options);
  ctx.dump.begin(handle);
  try {
    const report = await scrapeSections(ctx);
    const profile = report.merged;

    const location = profile.location ? `"${profile.location}"` : "none";
    const bio = profile.linkedinBio ? `${profile.linkedinBio.length}c` : "none";
    ctx.log.debug(
      `[linkedin][scrape] ${handle}: ${profile.workHistory.length} work,` +
        ` ${profile.educationHistory.length} edu, location=${location} bio=${bio}` +
        ` completeness=${report.completeness.toFixed(2)}`,
    );
    if (report.drift.length > 0) {
      ctx.log.warn("[linkedin][scrape] layout drift", { drift: report.drift, handle });
    }
    if (profile.workHistory.length === 0 && profile.educationHistory.length === 0) {
      ctx.log.warn("[linkedin][scrape] empty work and education", {
        handle,
        hasIdentity: report.sections.some((s) => s.id === "identity" && s.status === "ok"),
        hasJsessionId: host.voyager.getCsrfToken() !== null,
        hasTopcard: Boolean(getTopcard(host.doc.current())),
        statuses: report.sections.map((s) => `${s.id}:${s.status}`),
      });
    }
    return profile;
  } finally {
    ctx.dump.finish(handle, ctx.memo.coverage);
  }
}

export type { ScrapedLinkedInProfile } from "#linkedin/scrape/contract.js";
export type { ScrapeOptions };
export { scrapeLinkedInProfile };
