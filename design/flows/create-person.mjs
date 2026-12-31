/** Create person: name first, then a photo, phone, email or link on demand. Phone first. */
import { desktopSections } from "./create-person/desktop.mjs";
import { createPersonParts } from "./create-person/parts.mjs";
import { phoneSections } from "./create-person/phone.mjs";

export const title = "Create person";
export const status = "proposed";

export function render(kit) {
  const parts = createPersonParts(kit);
  return [...phoneSections, ...desktopSections].map((draw) => draw(kit, parts));
}

export { styles } from "./create-person/styles.mjs";
