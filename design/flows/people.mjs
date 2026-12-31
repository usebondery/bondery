/** The people page: the list, find, select and the states, phone first. */
import { defs, styles as drawingStyles } from "./missing/drawings.mjs";
import { desktopSections } from "./people/desktop.mjs";
import { createParts } from "./people/parts.mjs";
import { createPhone, phoneSections } from "./people/phone.mjs";
import { styles as peopleStyles } from "./people/styles.mjs";

function decisions(kit) {
  return kit.section(
    "Why it works this way",
    "",
    kit.bullets(
      "<b>A row answers “which Ada?”</b> Today a phone shows the name and a cut-off headline, so two people with one name look the same.",
      "<b>Selecting is a mode on a phone.</b> You open people all the time and select them rarely, so the checkbox no longer costs space on every row.",
      "<b>No dots on a phone row.</b> Every action in that menu is also on the page of the person.",
      "<b>The count is the real count.</b> Today it says “50 total people” when only the first 50 are loaded.",
      "<b>One button for sort and tags.</b> Three icons become one. Columns only exist where there are columns.",
      "<b>Import leaves the phone list.</b> It stays on the empty page, on desktop and in Settings, and no longer covers the list.",
      "<b>The round search button stays.</b> It searches all of Bondery from every page. The field on this page narrows this list.",
      "<b>No A to Z strip at the edge.</b> People load 50 at a time, so a jump to S needs work on the server. Search gets there faster.",
    ),
  );
}

export const title = "People page";
export const status = "proposed";

export function render(kit) {
  const parts = createParts(kit);
  const phone = createPhone(kit, parts);
  return [
    defs,
    ...[...phoneSections, ...desktopSections].map((section) => section(kit, parts, phone)),
    decisions(kit),
  ];
}

export const styles = `${drawingStyles}${peopleStyles}`;
