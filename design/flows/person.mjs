/** The person page: read first, act with one tap, edit in a sheet. Phone first, then desktop. */
import { desktopSections } from "./person/desktop.mjs";
import { createParts } from "./person/parts.mjs";
import { phoneSections } from "./person/phone.mjs";

export const title = "Person page";
export const status = "proposed";

export function render(kit) {
  const parts = createParts(kit);
  return [...phoneSections, ...desktopSections].map((draw) => draw(kit, parts));
}

export { styles } from "./person/styles.mjs";
