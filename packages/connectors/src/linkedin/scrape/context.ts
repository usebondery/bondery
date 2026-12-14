/**
 * Builds the per-scrape context and holds the work sections share.
 */

import type { ScrapeContext } from "#linkedin/scrape/contract.js";
import { createVoyagerDump } from "#linkedin/scrape/fetchDetails/voyagerDump.js";
import {
  fetchVoyagerProfile,
  type VoyagerProfile,
} from "#linkedin/scrape/fetchDetails/voyagerProfile.js";
import { ensureProfileSectionsLoaded } from "#linkedin/scrape/sduiProfile.js";
import type { LinkedInHost } from "#linkedin/scrape/transport/types.js";

/** One global budget for a whole profile. A section that misses it reports `timeout`. */
const DEFAULT_DEADLINE_MS = 60_000;

interface ScrapeContextOptions {
  /** Time budget for the whole profile. Defaults to 60 seconds. */
  deadlineMs?: number;
  skipNetworkLogos?: boolean;
}

/**
 * Creates the context for one scrape of `handle`. The Voyager dump and the memo belong to the
 * context, so two scrapes never share state.
 */
function createScrapeContext(
  host: LinkedInHost,
  handle: string,
  options: ScrapeContextOptions = {},
): ScrapeContext {
  return {
    deadlineAt: host.now() + (options.deadlineMs ?? DEFAULT_DEADLINE_MS),
    doc: host.doc,
    dump: createVoyagerDump(host.debug),
    handle,
    log: host.log,
    memo: { coverage: [], profile: null, sectionsLoaded: null },
    net: host.voyager,
    now: host.now,
    scrollTo: host.scrollTo,
    skipNetworkLogos: options.skipNetworkLogos ?? false,
  };
}

/**
 * Starts the wait for LinkedIn's lazy-loaded sections, once per scrape. Sections that read the
 * page call this first, so the wait overlaps their network requests.
 */
function startSectionsLoad(ctx: ScrapeContext): Promise<boolean> {
  ctx.memo.sectionsLoaded ??= ensureProfileSectionsLoaded(ctx);
  return ctx.memo.sectionsLoaded;
}

/**
 * The Voyager profile responses behind every section, requested once per scrape. The first
 * section to ask sends the requests. The others share the promise.
 */
function loadProfile(ctx: ScrapeContext): Promise<VoyagerProfile> {
  if (!ctx.memo.profile) {
    const entry: NonNullable<ScrapeContext["memo"]["profile"]> = {
      promise: fetchVoyagerProfile(ctx).then((profile) => {
        entry.settled = profile;
        return profile;
      }),
    };
    ctx.memo.profile = entry;
  }
  return ctx.memo.profile.promise;
}

export type { ScrapeContextOptions };
export { createScrapeContext, DEFAULT_DEADLINE_MS, loadProfile, startSectionsLoad };
