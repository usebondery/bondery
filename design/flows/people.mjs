/** The list on the people page: a phone list in the table component. Desktop stays as it is. */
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
      "<b>The list only.</b> The filter and sort drawers, the action sheet, Create person and Import stay as they are.",
      "<b>A row answers “which Ada?”</b> Today a phone shows the name and a cut-off headline, so two people with one name look the same.",
      "<b>Press and hold selects.</b> The Bondery phone app does the same. The browser no longer shows its own link menu on a held row.",
      "<b>Photos stay while you select.</b> You choose people by face, and only the check says who is in.",
      "<b>No checkbox and no dots on a phone row.</b> Every action in that menu is also on the page of the person.",
      "<b>No Visible columns button on a phone.</b> The phone list has no columns to show or hide.",
      "<b>The count is the real count.</b> Today it says “50 total people” when only the first 50 are loaded.",
    ),
  );
}

export const title = "People page: the list";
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
