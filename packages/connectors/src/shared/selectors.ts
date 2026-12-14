/**
 * The selector entry shape shared by every network. Each network keeps its own registry in
 * `<network>/selectors.ts`; that file is the only place in its folder that may hold a CSS selector
 * string. `pnpm run check:connector-selectors` enforces this.
 *
 * Every selector has an id and a kind. The id names the selector in drift reports. The kind says
 * how likely the network is to break it:
 *
 * - `stable`: an element name, an `href` shape or a media URL shape. It is part of the page's
 *   meaning, so the network rarely changes it.
 * - `test-hook`: a `data-*` attribute that exists for tests or tracking. It can disappear.
 * - `risky`: a generated or internal name: a `componentkey` fragment, a class, or a legacy `#id`.
 *   Expect it to break. A miss on a risky selector is a lower alarm than a miss on a stable one.
 */

export type SelectorKind = "risky" | "stable" | "test-hook";

export interface SelectorDef {
  id: string;
  kind: SelectorKind;
  /** Why the selector is fragile, for a drift report. For example `locale-dependent`. */
  note?: string;
  selector: string;
}
