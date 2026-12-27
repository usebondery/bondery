/**
 * Helpers every section uses: the four-outcome classification, the page-loaded check and the
 * registry hit list.
 */

import type {
  ScrapeContext,
  SectionErrorCode,
  SectionId,
  SectionResult,
} from "#linkedin/scrape/contract.js";
import { text } from "#linkedin/scrape/sduiProfile.js";
import { S } from "#linkedin/scrape/selectors.js";
import type { SelectorDef } from "#shared/selectors.js";

type Presence = "present" | "absent" | "unknown";

/** Ids of the selectors that match at least one element of `doc`. */
function matchedIds(doc: Document, defs: readonly SelectorDef[]): string[] {
  return defs.filter((def) => doc.querySelector(def.selector) !== null).map((def) => def.id);
}

/**
 * Anchors that belong to the profile itself: inside `main`, and not inside an `aside`. Sidebars
 * such as "People also viewed" link other members' companies and schools, and must not make
 * this profile look like it has a section.
 */
function countProfileAnchors(doc: Document, def: SelectorDef): number {
  const main = doc.querySelector(S.main.selector);
  if (!main) {
    return 0;
  }
  return [...main.querySelectorAll(def.selector)].filter(
    (anchor) => anchor.closest(S.aside.selector) === null,
  ).length;
}

/**
 * True when the page shows a profile heading. Without one, the page did not load or LinkedIn
 * replaced it, so the absence of a section proves nothing.
 */
function profilePageLoaded(doc: Document): boolean {
  return [...doc.querySelectorAll(S.h1.selector)].some((heading) => text(heading).length > 0);
}

/** `present` for a positive count, `absent` for zero on a loaded page, `unknown` otherwise. */
function presenceFromCount(doc: Document, count: number): Presence {
  if (count > 0) {
    return "present";
  }
  return profilePageLoaded(doc) ? "absent" : "unknown";
}

/**
 * Presence from the anchors of the profile's own `main` (see `countProfileAnchors`). A page
 * without `main` is not a loaded profile, so the answer is `unknown`.
 */
function presenceFromProfileAnchors(doc: Document, def: SelectorDef): Presence {
  if (!doc.querySelector(S.main.selector)) {
    return "unknown";
  }
  return presenceFromCount(doc, countProfileAnchors(doc, def));
}

interface SettleInput<T> {
  ctx: ScrapeContext;
  /** `null` when no extractor found data. An empty array counts as data found only if you pass it. */
  found: T | null;
  hits: string[];
  id: SectionId;
  presence: Presence;
  source: "voyager" | "dom";
  startedAt: number;
}

/**
 * Applies the four-outcome table:
 *
 * | presence | data | status |
 * |---|---|---|
 * | any | found | `ok` |
 * | absent | none | `empty` |
 * | present | none | `layout-drift` |
 * | unknown | none | `failed` |
 */
function settle<T>(input: SettleInput<T>): SectionResult<T> {
  const { ctx, found, hits, id, presence, source, startedAt } = input;
  const elapsedMs = ctx.now() - startedAt;
  if (found !== null) {
    return { elapsedMs, hits, id, source, status: "ok", value: found };
  }
  if (presence === "absent") {
    return { elapsedMs, hits, id, source: "none", status: "empty", value: null };
  }
  const drift = presence === "present";
  const code: SectionErrorCode = drift ? "selector-miss" : "unknown";
  const message = drift
    ? `The page shows the ${id} section, but no extractor found data in it.`
    : `The page does not show whether it has a ${id} section, and no data was found.`;
  return {
    elapsedMs,
    error: { code, message },
    hits,
    id,
    source: "none",
    status: drift ? "layout-drift" : "failed",
    value: null,
  };
}

export type { Presence };
export { matchedIds, presenceFromCount, presenceFromProfileAnchors, profilePageLoaded, settle };
