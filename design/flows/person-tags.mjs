/** Tags of one person: show, add, create and edit, with a custom color. Rendered with our components. */
const title = "Tags of a person";
const status = "built";
const scenes = new URL("./person-tags/scenes.tsx", import.meta.url);

/** The size of the page scenes in `scenes.tsx`. */
const PAGE = { height: 460 };

/** The editor of a tag and its color picker. */
function colorSections(kit, phone) {
  return [
    kit.section(
      "3. Phone: edit the tag and its color",
      "Thirteen colors, then a color wheel for your own. The pill at the top changes while you choose.",
      kit.row(
        phone(
          "edit",
          "No custom color yet",
          "The last circle is a color wheel. It opens the picker.",
        ),
        phone(
          "edit-custom",
          "Custom color in use",
          "The wheel becomes a ring around your color. The check shows that it is selected.",
        ),
        phone(
          "edit-kept",
          "Then another color",
          "Your color stays in the ring while the sheet is open, ready to use again.",
        ),
        phone("edit-exists", "Name already used", "The error is at the field."),
      ),
    ),
    kit.section(
      "4. Phone: custom color",
      "Opens from the color wheel. It starts on your custom color, or else on the color the tag has now.",
      kit.row(
        phone("picker", "Choose a color", "Move the picker, and the code follows as HEX."),
        phone(
          "picker-rgb",
          "Another format",
          "The picker and the pill follow the code. We save the color as HEX.",
        ),
        phone("picker-wrong", "Code not complete", "The pill keeps the last color that works."),
      ),
      kit.bullets(
        "<b>Every common format.</b> HEX with three or six digits, with or without #. RGB and HSL, with commas or spaces.",
        "<b>No transparency.</b> A tag has a solid color, so we leave that part of a code out.",
      ),
    ),
  ];
}

function render(kit) {
  const shot = (scene, heading) => kit.capture("person-tags", scene, heading);
  const phone = (scene, heading, note, options = {}) =>
    kit.phone({ note, title: heading, ...options }, shot(scene, heading));
  const withKeyboard = (scene, heading, note) =>
    kit.phone({ note, title: heading }, shot(scene, heading), kit.keyboard());
  const desktop = (scene, heading, note) =>
    kit.desktop({ note, title: heading }, shot(scene, heading));

  return [
    kit.section(
      "1. Phone: on the page",
      "The tags look as they do today. What changes is the field around them: it goes away, and a tap on a tag shows everyone who has it.",
      kit.row(
        phone(
          "page",
          "Filled in",
          "Larger pills, so a thumb can hit them. Edit opens the list.",
          PAGE,
        ),
        phone(
          "page-empty",
          "No tags yet",
          "Add tags is in the place of Edit tags, and opens the same list.",
          PAGE,
        ),
        phone("page-narrow", "320px, many and long", "A long name is cut to one line.", {
          height: 620,
          width: 320,
        }),
      ),
    ),
    kit.section(
      "2. Phone: add, remove and create",
      "Each tap saves, as today. The pill in the list is the pill on the page.",
      kit.row(
        phone("list", "Edit tags", "Ada's tags are on top. The pencil edits the tag itself."),
        withKeyboard("list-match", "Search", "Matches first, and Create is always last."),
        withKeyboard(
          "list-create",
          "New tag",
          "This opens the form, with the name filled in. Nothing is saved yet.",
        ),
        phone(
          "create",
          "Create tag",
          "It starts on a color that no other tag has. Change it, or create.",
        ),
        withKeyboard("list-created", "Just created", "The field is empty, ready for the next one."),
        phone("list-failed", "Couldn't save", "The check goes back, and the sheet stays open."),
      ),
    ),
    ...colorSections(kit, phone),
    kit.section(
      "5. Phone: dark theme",
      "",
      kit.row(
        phone("page-dark", "Page", "The same pills.", { ...PAGE, theme: "dark" }),
        phone("list-dark", "Edit tags", "The same list.", { theme: "dark" }),
        phone("edit-dark", "Edit tag", "The same form.", { theme: "dark" }),
        phone("picker-dark", "Custom color", "The same picker.", { theme: "dark" }),
      ),
    ),
    kit.section(
      "6. Desktop",
      "The list is a popover at its button, and the color picker is a popover at the color wheel.",
      desktop("desk-page", "On the page", "The same pills, and the button is in the heading."),
      desktop(
        "desk-list",
        "Edit tags",
        "Type to search. Arrows move, Enter adds or removes, Escape closes.",
      ),
      desktop("desk-edit", "Edit tag", "The dialog of today, with circles in place of the code."),
      desktop("desk-picker", "Custom color", "The dialog stays in view, so you can compare."),
    ),
  ];
}

const styles = ".wf-phone > .wf-image, .wf-desktop > .wf-image { flex: none; }";

export { render, scenes, status, styles, title };
