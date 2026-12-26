/**
 * Identity: name, headline and photo. The page topcard and the Voyager profile both supply it.
 */

import { loadProfile, startSectionsLoad } from "#linkedin/scrape/context.js";
import type { ScrapeContext, SectionScraper } from "#linkedin/scrape/contract.js";
import {
  displayNameFromLinkedInHandle,
  extractSduiIdentity,
  type SduiIdentity,
} from "#linkedin/scrape/sduiProfile.js";
import { keptPreferDom, type Side, setFlag } from "#linkedin/scrape/sections/coverage.js";
import { matchedIds, profilePageLoaded, settle } from "#linkedin/scrape/sections/shared.js";
import { S } from "#linkedin/scrape/selectors.js";

/** Consulted for drift reports. */
const IDENTITY_SELECTORS = [S.h1, S.topcard, S.personNameHook, S.profilePhotoImage] as const;

/** The topcard identity wins field by field. Voyager fills what it left out. */
function mergeIdentities(
  sdui: SduiIdentity | null,
  voyager: SduiIdentity | null,
): SduiIdentity | null {
  if (!sdui || !voyager) {
    return sdui ?? voyager;
  }
  return {
    firstName: sdui.firstName,
    fullName: sdui.fullName,
    headline: sdui.headline ?? voyager.headline,
    lastName: sdui.lastName ?? voyager.lastName,
    middleName: sdui.middleName ?? voyager.middleName,
    profilePhotoUrl: sdui.profilePhotoUrl ?? voyager.profilePhotoUrl,
  };
}

function addCoverage(
  ctx: ScrapeContext,
  dom: SduiIdentity | null,
  voyager: SduiIdentity | null,
  merged: SduiIdentity | null,
): void {
  const usedHandleName = !merged && displayNameFromLinkedInHandle(ctx.handle) !== null;
  const nameKept = (field: "firstName" | "lastName"): Side | "handle" => {
    const side = keptPreferDom(dom?.[field], voyager?.[field]);
    return side === "none" && usedHandleName ? "handle" : side;
  };
  ctx.memo.coverage.push(
    {
      dom: dom?.firstName ?? "",
      field: "firstName",
      kept: nameKept("firstName"),
      voyager: voyager?.firstName ?? "",
    },
    {
      dom: dom?.lastName ?? "",
      field: "lastName",
      kept: nameKept("lastName"),
      voyager: voyager?.lastName ?? "",
    },
    {
      dom: dom?.headline ?? "",
      field: "headline",
      kept: keptPreferDom(dom?.headline, voyager?.headline),
      voyager: voyager?.headline ?? "",
    },
    {
      dom: setFlag(dom?.profilePhotoUrl),
      field: "photo",
      kept: keptPreferDom(dom?.profilePhotoUrl, voyager?.profilePhotoUrl),
      voyager: setFlag(voyager?.profilePhotoUrl),
    },
  );
}

const identitySection: SectionScraper<SduiIdentity> = {
  dependsOn: [],
  id: "identity",
  /**
   * Signal: a non-empty `<h1>` anywhere in the page.
   *
   * Every profile has a name, so the section can never be `absent`. The only question is whether
   * the page loaded. An `<h1>` answers that without the topcard `componentkey` selector, which is
   * the extractor's own (risky) anchor, so the signal survives a topcard markup change. With an
   * `<h1>` and no extracted name the section reports `layout-drift`. Without one the page did not
   * load, so the answer is `unknown` and the status is `failed`.
   */
  presence: (ctx): "present" | "unknown" =>
    profilePageLoaded(ctx.doc.current()) ? "present" : "unknown",
  scrape: async (ctx) => {
    const startedAt = ctx.now();
    const loading = startSectionsLoad(ctx);
    const meta = await loadProfile(ctx);
    await loading;

    const doc = ctx.doc.current();
    const sdui = extractSduiIdentity(doc, ctx.handle);
    const merged = mergeIdentities(sdui, meta.identity);
    addCoverage(ctx, sdui, meta.identity, merged);

    return settle({
      ctx,
      found: merged,
      hits: matchedIds(doc, IDENTITY_SELECTORS),
      id: "identity",
      presence: identitySection.presence(ctx),
      source: sdui ? "dom" : "voyager",
      startedAt,
    });
  },
};

export { identitySection, mergeIdentities };
