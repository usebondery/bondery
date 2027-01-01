/** The phone screens: three ways to show them, the page, and the two sheets. */
import { ADA, MARY } from "../person/parts.mjs";
import { box, CLIMBING, GROUPS, MANY_GROUPS, MANY_TAGS, TAGS } from "./parts.mjs";

const TAG_HINT = "Search or create a tag…";
const GROUP_HINT = "Search or create a group…";
const MATHEMATICS = { ...TAGS[1], people: ["AL", "CB", "MS"] };
const NEW_GROUP_COLOR = "#15aabf";

const tabs = (active = "About") =>
  box(
    "tabs",
    ...["Interactions", "About", "LinkedIn"].map(
      (name) => `<span${name === active ? " data-active" : ""}>${name}</span>`,
    ),
  );

function createPhone(kit, parts) {
  const dates = parts.section(
    "Important Dates",
    "Add date",
    kit.card(
      parts.person.fact({
        leading: '<span class="person-emoji">🎂</span>',
        text: "7 days before",
        title: "Birthday, December 10",
      }),
    ),
  );
  const top = (name = ADA.name) => [kit.topBar({ hasBack: true, title: name }), tabs()];
  const page = ({ body, name, ...options }) =>
    kit.phone(
      { isScrollable: true, ...options },
      ...top(name),
      kit.content({}, ...body),
      parts.person.personBar,
    );
  const behind = [...top(), kit.content({}, parts.groups(), parts.tags())];
  // With the keyboard open, the second section would end below it.
  const behindKeyboard = [...top(), kit.content({}, parts.groups())];
  const done = kit.buttonStack({ align: "center" }, { label: "Done", tone: "primary" });
  const tagSheet = (query, ...rows) =>
    kit.modal(
      { icon: "Tags", title: "Edit tags" },
      parts.search(TAG_HINT, query),
      parts.list(...rows),
      done,
    );
  const groupSheet = (query, ...rows) =>
    kit.modal(
      { icon: "UsersGroup", title: "Edit groups" },
      parts.search(GROUP_HINT, query),
      parts.list(...rows),
      done,
    );
  return { behind, behindKeyboard, dates, groupSheet, page, tagSheet };
}

function optionsSection(kit, parts) {
  const tile = ({ count, color, emoji, name }) =>
    `<div class="labels-tile" style="--tag:${color}"><span>${emoji}</span><div><b>${name}</b><p>${count} people</p></div>${kit.icon("ChevronRight")}</div>`;
  return kit.section(
    "1. Three ways to show them",
    "Today they have a tab of their own. A group is a tall tile with the face of the person you already have open.",
    kit.row(
      kit.phone(
        {
          isFit: true,
          note: "Short, and room for many. A group has an emoji and corners, a tag has a dot and is round.",
          title: "A. Chips (my pick)",
        },
        box("stack", parts.groups(), parts.tags()),
      ),
      kit.phone(
        {
          isFit: true,
          note: "Shows how big a group is. Three groups already fill half a phone.",
          title: "B. Groups as rows",
        },
        box(
          "stack",
          parts.section("Groups", "Edit groups", box("tiles", ...GROUPS.slice(0, 2).map(tile))),
          parts.tags(),
        ),
      ),
      kit.phone(
        {
          isFit: true,
          note: "Always in view. But it pushes Call and Email down, and one Edit must open two things.",
          title: "C. Under the name",
        },
        parts.person.identity(ADA),
        box(
          "under",
          parts.chips([...GROUPS.slice(0, 2), ...TAGS.slice(0, 2)]),
          `<span class="labels-tag labels-more">${kit.icon("Pencil", { size: 16 })}Edit</span>`,
        ),
      ),
    ),
  );
}

function pageSection(kit, parts, phone) {
  return kit.section(
    "2. Phone: on the page",
    "They are the first thing in About, and the Organize tab goes away. Tap a group to open it. Tap a tag to see everyone who has it.",
    kit.row(
      phone.page({
        body: [parts.groups(), parts.tags(), phone.dates],
        note: "Edit is a light action, as at Notes. The big buttons are for adding.",
        title: "Filled in",
      }),
      phone.page({
        body: [
          parts.section("Groups", "Add to a group", ""),
          parts.section("Tags", "Add tags", ""),
          phone.dates,
        ],
        name: MARY.name,
        note: "The same button as for dates. No empty box, and no text about what is missing.",
        title: "Nothing yet",
      }),
      phone.page({
        body: [parts.groups(MANY_GROUPS), parts.tags(MANY_TAGS.slice(0, 7), 2)],
        note: "A long name is cut to one line. After five lines the rest waits behind “more”.",
        title: "320px, many and long",
        width: 320,
      }),
      phone.page({
        body: [
          parts.section("Groups", "Edit groups", parts.skeleton()),
          parts.section("Tags", "Edit tags", parts.skeleton()),
        ],
        note: "The same height as one line of chips.",
        title: "Loading",
      }),
    ),
  );
}

function tagSection(kit, parts, phone) {
  const buttons = kit.buttonStack(
    { align: "center" },
    { label: "Save", tone: "primary" },
    { icon: "Trash", label: "Delete", tone: "danger" },
    { label: "Cancel" },
  );
  return kit.section(
    "3. Phone: edit the tags",
    "One sheet to add, remove, create and rename. Each tap saves, so there is nothing to lose when you close it.",
    kit.row(
      kit.phone(
        {
          isScrollable: true,
          note: "Ada's tags are on top. A tapped row stays where it is until you close the sheet.",
          title: "Add or remove",
        },
        ...phone.behind,
        phone.tagSheet(undefined, ...parts.rows(TAGS)),
      ),
      kit.phone(
        {
          note: "No form. One tap creates the tag, adds it to Ada and picks a free color.",
          title: "Not there yet",
        },
        ...phone.behindKeyboard,
        phone.tagSheet("Climbing", parts.createRow("Create “Climbing”", true)),
        kit.keyboard(),
      ),
      kit.phone(
        {
          note: "The field is empty again, ready for the next one.",
          title: "Just created",
        },
        ...phone.behindKeyboard,
        phone.tagSheet("", ...parts.rows([CLIMBING, ...TAGS.slice(0, 2)], { onCount: 3 })),
        kit.keyboard(),
      ),
      kit.phone(
        {
          note: "From the pencil. It says who else changes, which today nothing does.",
          title: "Edit the tag itself",
        },
        ...phone.behind,
        kit.modal(
          { icon: "ArrowLeft", title: "Edit tag" },
          "<p>Changes show on all 21 people with this tag.</p>",
          parts.tag.fields({ tag: MATHEMATICS }),
          buttons,
        ),
      ),
      kit.phone(
        {
          isScrollable: true,
          note: "The check goes back to what is stored. The sheet stays open.",
          title: "Couldn't save",
        },
        ...phone.behind,
        phone.tagSheet(undefined, ...parts.rows(TAGS)),
        kit.toast("Couldn't add Alumni", "Check your connection and try again."),
      ),
    ),
  );
}

function groupForm(kit, parts) {
  return kit.modal(
    { icon: "ArrowLeft", title: "Create group" },
    box(
      "name",
      kit.field({ label: "Emoji", value: "🧗" }),
      kit.field({ label: "Name", value: "Climbing" }),
    ),
    parts.tag.swatches(NEW_GROUP_COLOR),
    kit.field({
      label: "Description (optional)",
      value: '<span class="wf-dim">e.g. Thursdays at the wall</span>',
    }),
    "<p>Ada Lovelace will be in this group.</p>",
    kit.buttonStack({ align: "center" }, { label: "Create", tone: "primary" }, { label: "Cancel" }),
  );
}

function groupSection(kit, parts, phone) {
  return kit.section(
    "4. Phone: edit the groups",
    "The same sheet, so you learn it once. Only creating differs, because a group has an emoji that you see everywhere.",
    kit.row(
      kit.phone(
        {
          isScrollable: true,
          note: "Replaces the tiles and their three labels. The group button in the bar opens this too.",
          title: "Add or remove",
        },
        ...phone.behind,
        phone.groupSheet(undefined, ...parts.rows(GROUPS)),
      ),
      kit.phone(
        {
          note: "Matches come first. Create is always the last row.",
          title: "Search",
        },
        ...phone.behindKeyboard,
        phone.groupSheet("cl", parts.row(GROUPS[2]), parts.createRow("Create “cl”…")),
        kit.keyboard(),
      ),
      kit.phone(
        {
          note: "The name is filled in, and so are an emoji and a color. Create works at once.",
          title: "Create a group",
        },
        ...phone.behind,
        groupForm(kit, parts),
      ),
      kit.phone(
        {
          note: "The first group of the account. Tags look the same.",
          title: "No groups at all",
        },
        ...phone.behind.slice(0, 2),
        kit.content(
          {},
          parts.section("Groups", "Add to a group", ""),
          parts.section("Tags", "Add tags", ""),
        ),
        phone.groupSheet(
          undefined,
          box("none", "<b>No groups yet</b><p>A team, a class, a circle of friends.</p>"),
          parts.createRow("Create a group…"),
        ),
      ),
      kit.phone(
        { note: "Search and create need the list, so they wait.", title: "Couldn't load" },
        ...phone.behind,
        kit.modal(
          { icon: "UsersGroup", title: "Edit groups" },
          box(
            "none",
            "<b>Couldn't load your groups</b><p>Check your connection and try again.</p>",
          ),
          kit.buttonStack({ align: "center" }, { icon: "Refresh", label: "Retry" }),
        ),
      ),
    ),
  );
}

function darkSection(kit, parts, phone) {
  return kit.section(
    "5. Phone: dark theme",
    "",
    kit.row(
      phone.page({
        body: [parts.groups(), parts.tags(TAGS.slice(0, 4)), phone.dates],
        note: "Names use the normal text color. Today yellow text on pale yellow is hard to read.",
        theme: "dark",
        title: "Page",
      }),
      kit.phone(
        { isScrollable: true, note: "The same sheet.", theme: "dark", title: "Edit tags" },
        ...phone.behind,
        phone.tagSheet(undefined, ...parts.rows(TAGS)),
      ),
      kit.phone(
        { note: "The same form.", theme: "dark", title: "Create a group" },
        ...phone.behind,
        groupForm(kit, parts),
      ),
    ),
  );
}

const withPhone = (draw) => (kit, parts) => draw(kit, parts, createPhone(kit, parts));

export { GROUP_HINT, MATHEMATICS, TAG_HINT, tabs };
export const phoneSections = [
  optionsSection,
  ...[pageSection, tagSection, groupSection, darkSection].map(withPhone),
];
