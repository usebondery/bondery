/**
 * Bio: the About text. Voyager and the page both supply it. The longer text wins.
 */

import { loadProfile, startSectionsLoad } from "#linkedin/scrape/context.js";
import type { SectionScraper } from "#linkedin/scrape/contract.js";
import { pollUntil } from "#linkedin/scrape/pollUntil.js";
import { extractSduiBio, text } from "#linkedin/scrape/sduiProfile.js";
import { keptLongerText } from "#linkedin/scrape/sections/coverage.js";
import {
  matchedIds,
  type Presence,
  presenceFromCount,
  settle,
} from "#linkedin/scrape/sections/shared.js";
import { S } from "#linkedin/scrape/selectors.js";

/** How long to scroll and wait for a lazy-loaded About card. */
const BIO_WAIT_MS = 5000;
/** Scroll position that brings the About card into view on a profile page. */
const BIO_SCROLL_Y = 480;
const ABOUT_HEADING_RE = /^about$/iu;

/** Presence signals that do not depend on the UI language. */
const LOCALE_FREE_SIGNALS = [S.aboutId, S.aboutSectionHasId, S.aboutAny] as const;

const BIO_SELECTORS = [
  S.h2,
  S.aboutTopLevel,
  S.aboutAny,
  S.aboutSectionHasId,
  S.aboutId,
  S.aboutTextBox,
] as const;

function pickLongerText(a?: string, b?: string): string | undefined {
  if (!a) {
    return b;
  }
  if (!b) {
    return a;
  }
  return a.length >= b.length ? a : b;
}

const bioSection: SectionScraper<string> = {
  dependsOn: ["identity"],
  id: "bio",
  /**
   * Signals, in order. The first that matches decides `present`:
   * 1. `#about`, `section:has(#about)` or a `componentkey` that holds "About". These do not
   *    depend on the UI language, so drift detection works on every LinkedIn locale.
   * 2. An `<h2>` whose text is "About". This is a visible label, so it survives a change to the
   *    attributes above, but it matches the English UI only.
   *
   * A profile without a bio has no About card, so none of these match: `absent` on a loaded page.
   * The attribute signals are also what the extractors read, so on a page where LinkedIn renames
   * them, only the heading is left to detect the change.
   */
  presence: (ctx): Presence => {
    const doc = ctx.doc.current();
    if (LOCALE_FREE_SIGNALS.some((def) => doc.querySelector(def.selector) !== null)) {
      return "present";
    }
    const headings = [...doc.querySelectorAll(S.h2.selector)];
    return presenceFromCount(doc, headings.filter((h) => ABOUT_HEADING_RE.test(text(h))).length);
  },
  scrape: async (ctx) => {
    const startedAt = ctx.now();
    const loading = startSectionsLoad(ctx);
    const meta = await loadProfile(ctx);
    await loading;

    const doc = ctx.doc.current();
    let domBio = extractSduiBio(doc);
    let bio = pickLongerText(meta.bio, domBio);
    if (!bio) {
      // LinkedIn mounts the About card on scroll.
      await pollUntil(
        () => Boolean(extractSduiBio(doc)),
        BIO_WAIT_MS,
        () => {
          ctx.scrollTo?.(BIO_SCROLL_Y);
        },
      );
      domBio = extractSduiBio(doc);
      bio = domBio;
    }

    ctx.memo.coverage.push({
      dom: domBio ? `${domBio.length}c` : "",
      field: "bio",
      kept: bio ? keptLongerText(domBio, meta.bio) : "none",
      voyager: meta.bio ? `${meta.bio.length}c` : "",
    });

    return settle({
      ctx,
      found: bio ?? null,
      hits: matchedIds(doc, BIO_SELECTORS),
      id: "bio",
      presence: bioSection.presence(ctx),
      source: meta.bio && meta.bio === bio ? "voyager" : "dom",
      startedAt,
    });
  },
};

export { bioSection, pickLongerText };
