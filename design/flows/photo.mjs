/** The photo of a person and of yourself: upload, fit in the circle, adjust, remove. Phone first. */
import { desktopSections } from "./photo/desktop.mjs";
import { createPhotoParts } from "./photo/parts.mjs";
import { phoneSections } from "./photo/phone.mjs";

export const title = "Photo of a person";
export const status = "proposed";

export function render(kit) {
  const parts = createPhotoParts(kit);
  return [...phoneSections, ...desktopSections].map((draw) => draw(kit, parts));
}

export { styles } from "./photo/styles.mjs";
