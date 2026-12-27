/**
 * The Instagram selector registry. This is the only file under `src/instagram` that holds a CSS
 * selector string. The entry shape and the meaning of each kind are in `#shared/selectors.js`.
 *
 * Selectors that only choose where to mount the extension's button stay in the extension. They
 * place UI and do not read data.
 */
import type { SelectorDef } from "#shared/selectors.js";

/** The static registry. `selectors.test.ts` checks that every entry is a well-formed `SelectorDef`. */
export const S = {
  bioInHeader: {
    id: "bio-in-header",
    kind: "stable",
    selector: "header div[dir='auto'] span",
  },
  bioInHeaderSection: {
    id: "bio-in-header-section",
    kind: "stable",
    selector: "header section div[dir='auto'] span",
  },
  bioInMainHeader: {
    id: "bio-in-main-header",
    kind: "stable",
    selector: "section main header div[dir='auto'] span",
  },
  profileName: {
    id: "profile-name",
    kind: "risky",
    note: "A run of generated utility classes. Instagram rebuilds them on any style change.",
    selector:
      ".x1lliihq.x1plvlek.xryxfnj.x1n2onr6.xyejjpt.x15dsfln.x193iq5w.xeuugli.x1fj9vlw.x13faqbe.x1vvkbs.x1s928wv.xhkezso.x1gmr53x.x1cpjm7i.x1fgarty.x1943h6x.x1i0vuye.xvs91rp.xo1l8bm.x5n08af.x10wh9bi.xpm28yp.x8viiok.x1o7cslx",
  },
} as const;

/** The bio selectors in the order the reader tries them. The first one with text wins. */
export const BIO_SELECTORS: readonly SelectorDef[] = [
  S.bioInHeaderSection,
  S.bioInHeader,
  S.bioInMainHeader,
];

/**
 * The profile photo of one user. The id is in the `alt` text, which Instagram writes in the
 * viewer's language, so the selector only matches the English page.
 */
export function profilePhotoSelector(username: string): SelectorDef {
  const escaped = username.replace(/["\\]/gu, "\\$&");
  return {
    id: "profile-photo-image",
    kind: "risky",
    note: "locale-dependent",
    selector: `img[alt="${escaped}'s profile picture"]`,
  };
}
