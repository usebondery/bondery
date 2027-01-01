/** The desktop screens: two columns, and a popover in the place of the sheet. */
import { box, GROUPS, TAGS } from "./parts.mjs";
import { GROUP_HINT, MATHEMATICS, TAG_HINT, tabs } from "./phone.mjs";

function desktopPage(kit, parts) {
  const page = (overlay = "") =>
    box(
      "desk",
      tabs(),
      box("columns", parts.groups(), `<div class="labels-anchor">${parts.tags()}${overlay}</div>`),
      box("rule"),
      parts.section(
        "Important Dates",
        "Add date",
        kit.card(
          parts.person.fact({
            leading: '<span class="person-emoji">🎂</span>',
            text: "7 days before",
            title: "Birthday, December 10",
          }),
        ),
      ),
    );
  const popover = box(
    "popover",
    parts.search(TAG_HINT, ""),
    parts.list(...parts.rows(TAGS, { active: 2 })),
  );
  const footer = `<div class="tags-footer">${kit.button({ icon: "Trash", label: "Delete", tone: "danger" })}<div>${kit.button({ label: "Cancel" })}${kit.button({ label: "Save", tone: "primary" })}</div></div>`;
  return kit.section(
    "6. Desktop: side by side, and a popover",
    "The two sections share one line. The sheet becomes a popover at its button, so the page stays where it is.",
    kit.desktop({ note: "Every button is at the end of its heading.", title: "About" }, page()),
    kit.desktop(
      {
        note: "Opens with the cursor in the field. Arrows move, Enter adds or removes, Escape closes.",
        title: "Edit tags",
      },
      page(popover),
    ),
    kit.desktop(
      {
        note: "The pencil and Create a group open a dialog, as today.",
        title: "Edit the tag itself",
      },
      page(),
      kit.modal(
        { icon: "Tag", title: "Edit tag" },
        "<p>Changes show on all 21 people with this tag.</p>",
        parts.tag.fields({ tag: MATHEMATICS }),
        footer,
      ),
    ),
  );
}

function desktopDetails(kit, parts) {
  const popover = (options, ...content) =>
    kit.phone({ isFit: true, width: 400, ...options }, box("popover", ...content));
  return kit.section(
    "7. Desktop: inside the popover",
    "",
    kit.row(
      popover(
        { note: "The same list as on the phone.", title: "Edit groups" },
        parts.search(GROUP_HINT, ""),
        parts.list(...parts.rows(GROUPS, { active: 2 })),
      ),
      popover(
        { note: "Enter creates it, because it is the only row.", title: "New tag" },
        parts.search(TAG_HINT, "Climbing"),
        parts.list(parts.createRow("Create “Climbing”", true)),
      ),
      popover(
        { note: "The best match is active, so Enter never makes a near copy.", title: "Search" },
        parts.search(TAG_HINT, "al"),
        parts.list(parts.row(TAGS[2], { isActive: true }), parts.createRow("Create “al”")),
      ),
    ),
    kit.bullets(
      "<b>A tap shows, a button edits.</b> Today a tap on a tag opens an editor that renames it for everyone, and the small X beside it removes it.",
      "<b>Everything saves at once.</b> Today tags do and groups do not. For many people at a time, on the People page, groups keep their Save button.",
      "<b>Backspace removes nothing.</b> Today it takes away the last tag when the field is empty, and there is no undo.",
      "<b>Old links work.</b> A link to the Organize tab opens About.",
      "<b>The same rules for both,</b> but never one mixed list. A group is where you know someone from. A tag is what kind of person they are.",
    ),
  );
}

export const desktopSections = [desktopPage, desktopDetails];
