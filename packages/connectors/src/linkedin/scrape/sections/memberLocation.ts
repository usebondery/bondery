/**
 * Location. Voyager is the only source: the topcard shows it next to the headline and the
 * company, and a text match cannot tell them apart.
 */

import { loadProfile } from "#linkedin/scrape/context.js";
import type { SectionScraper } from "#linkedin/scrape/contract.js";
import { keptPreferDom } from "#linkedin/scrape/sections/coverage.js";
import { type Presence, settle } from "#linkedin/scrape/sections/shared.js";

const locationSection: SectionScraper<string> = {
  dependsOn: ["identity"],
  id: "location",
  /**
   * Signal: did the Voyager profile response resolve the member's identity?
   *
   * Location is optional, and the code reads it only from Voyager, because the topcard text is
   * ambiguous. So the page cannot show on its own that a location exists. The response that
   * carries the member's name is the one that carries the place. When it resolved a name, it
   * answered for this member, and a missing location means the member stores none: `absent`, so
   * `empty`. A found location is `ok` whatever the signal says. When it resolved no name, the
   * profile requests failed or were blocked, and nothing says whether a location exists:
   * `unknown`, so `failed`.
   *
   * This signal cannot report `layout-drift`. A broken location parser looks like a member
   * without a stored place. The coverage table shows such a break.
   *
   * Call it after the Voyager requests settled. Before that it answers `unknown`.
   */
  presence: (ctx): Presence => (ctx.memo.profile?.settled?.identity ? "absent" : "unknown"),
  scrape: async (ctx) => {
    const startedAt = ctx.now();
    const meta = await loadProfile(ctx);
    ctx.memo.coverage.push({
      dom: "",
      field: "location",
      kept: keptPreferDom(undefined, meta.location),
      voyager: meta.location ?? "",
    });
    return settle({
      ctx,
      found: meta.location ?? null,
      hits: [],
      id: "location",
      presence: locationSection.presence(ctx),
      source: "voyager",
      startedAt,
    });
  },
};

export { locationSection };
