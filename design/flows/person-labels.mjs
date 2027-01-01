/** Groups and tags of one person: show, add, create and edit. The page around them is `person`. */
import { createParts as createPersonParts } from "./person/parts.mjs";
import { styles as personStyles } from "./person/styles.mjs";
import { desktopSections } from "./person-labels/desktop.mjs";
import { createParts } from "./person-labels/parts.mjs";
import { phoneSections } from "./person-labels/phone.mjs";
import { styles as labelStyles } from "./person-labels/styles.mjs";
import { createTagParts, styles as tagStyles } from "./tags.mjs";

export const title = "Groups and tags of a person";
export const status = "proposed";

export function render(kit) {
  const person = createPersonParts(kit);
  const parts = { ...createParts(kit), person, tag: createTagParts(kit) };
  return [...phoneSections, ...desktopSections].map((draw) => draw(kit, parts));
}

export const styles = `${personStyles}${tagStyles}${labelStyles}`;
