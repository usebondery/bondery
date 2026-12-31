/** The phone screens: the list, search and filter, select and the states. */
import { BY_INTERACTION, BY_NAME, box, GRACE, GRADY, TAGGED, TOTAL, UNUSUAL } from "./parts.mjs";

const PICKED = ["AL", "BL", "DR"];
const EMPTY = {
  actions: [
    { icon: "FileImport", label: "Import contacts", tone: "primary" },
    { icon: "UserPlus", label: "Create person", tone: "outline" },
  ],
  drawing: "person",
  text: "Import the contacts you already have, or add people one by one.",
  title: "No people yet",
};
const NO_MATCH = {
  actions: [{ icon: "X", label: "Clear search", tone: "outline" }],
  icon: "Search",
  text: "Check the spelling, or try a shorter name.",
  title: "No people match “Greta”",
};
const NO_TAGGED = {
  actions: [{ icon: "X", label: "Clear filter", tone: "outline" }],
  icon: "Tag",
  text: "Add this tag to a person, and they show up here.",
  title: "Nobody has the tag Investors",
};
const FAILED = {
  actions: [{ icon: "Refresh", label: "Retry", tone: "outline" }],
  icon: "CloudOff",
  text: "Check your connection and try again.",
  title: "Couldn't load your people",
};

function createPhone(kit, parts) {
  const bar = kit.topBar({ title: "People" });
  const tools = ({ active, isFocused, query } = {}) =>
    box(
      "tools",
      `<div class="wf-input wf-search"${isFocused ? " data-focus" : ""}>${kit.icon("Search")}${
        query
          ? `<span class="people-query">${query}</span>${kit.icon("X")}`
          : `<span class="people-hint">Search by name…</span>`
      }</div>`,
      ["Filter", "ArrowsSort"].map(
        (name) =>
          `<span class="wf-square"${name === active ? " data-active" : ""}>${kit.icon(name, { size: 22 })}</span>`,
      ),
    );
  const add = `<span class="people-import">${kit.icon("FileImport", { size: 24 })}</span><span class="people-add">${kit.icon("UserPlus", { size: 28 })}</span>`;
  const page = ({ summary, toolState, ...options }, ...body) =>
    kit.phone(
      { isScrollable: true, ...options },
      bar,
      kit.content({}, tools(toolState), parts.summary(summary), ...body),
      kit.searchButton(),
      add,
    );
  const actionBar = (count, disabled) =>
    box(
      "bar",
      `<b>${count}</b>`,
      ["CalendarPlus", "UsersPlus", "Trash", "Dots"].map(
        (name) =>
          `<span data-icon="${name}"${name === disabled ? " data-off" : ""}>${kit.icon(name, { size: 24 })}</span>`,
      ),
    );
  const picking = ({ count, disabled, selected = [], total = selected.length, ...options }) =>
    kit.phone(
      { isScrollable: true, ...options },
      bar,
      kit.content(
        {},
        tools(),
        parts.summary({ action: "Done", count }),
        parts.list(BY_NAME, { selected }),
      ),
      total > 0 && actionBar(total, disabled),
    );
  return { bar, page, picking, tools };
}

function listSection(kit, parts, phone) {
  return kit.section(
    "1. Phone: the list",
    "A row says who the person is, and the whole row opens them. Fewer rows fit than today, but two people with one name no longer look the same.",
    kit.row(
      phone.page(
        {
          note: "Name, then what they do. Letters help you scan. The buttons around the list stay as they are.",
          title: "The list",
        },
        parts.list(BY_NAME),
      ),
      phone.page(
        {
          note: "The headings become months, and each row shows its date. Nobody is left out.",
          summary: { count: `${TOTAL} people` },
          title: "Sorted by last interaction",
          toolState: { active: "ArrowsSort" },
        },
        parts.list(BY_INTERACTION, { hasDate: true }),
      ),
      phone.page(
        {
          note: "No headline: the location steps in. Nothing known: just the name, and no dash.",
          summary: { count: "4 people" },
          title: "Unusual people",
        },
        parts.list(UNUSUAL),
      ),
      phone.page(
        { note: "The smallest phone. Long text is cut to one line.", title: "320px", width: 320 },
        parts.list(BY_NAME),
      ),
    ),
  );
}

function findSection(kit, parts, phone) {
  return kit.section(
    "2. Phone: search and filter",
    "Both work as today, and so do the drawers they open. Only the list below them changes.",
    kit.row(
      kit.phone(
        {
          isScrollable: true,
          note: "The best match is on top, so there are no letters. The count follows what you type.",
          title: "Search, keyboard open",
        },
        phone.bar,
        kit.content(
          {},
          phone.tools({ isFocused: true, query: "gra" }),
          parts.summary({ count: "2 people" }),
          kit.card(parts.row(GRACE), parts.row(GRADY)),
        ),
        kit.keyboard(),
      ),
      phone.page(
        {
          note: "The filter button is purple while a tag is on, as today.",
          summary: { count: "5 people" },
          title: "Filtered by a tag",
          toolState: { active: "Filter" },
        },
        parts.list(TAGGED),
      ),
    ),
  );
}

function selectSection(kit, parts, phone) {
  return kit.section(
    "3. Phone: select people",
    "Press and hold a row to select it. From then on a tap selects, until you tap Done. Photos stay, and only a chosen person gets a check.",
    kit.row(
      phone.page(
        {
          note: "The row darkens under your finger. Scrolling cancels it, and a short tap still opens the person.",
          title: "Press and hold",
        },
        parts.list(BY_NAME, { held: "BL" }),
      ),
      phone.picking({
        count: `<u>Select all ${TOTAL}</u>`,
        note: "Barbara is selected before you lift your finger. The bar takes the place of the round buttons.",
        selected: ["BL"],
        title: "Selected",
      }),
      phone.picking({
        count: `<u>Select all ${TOTAL}</u>`,
        note: "Tap more rows to add them. Nothing in the list moves.",
        selected: PICKED,
        title: "Three chosen",
      }),
      phone.picking({
        count: "Select people",
        note: "The Select button leads here too, for people who don't know the gesture or can't hold.",
        title: "From the Select button",
      }),
      phone.picking({
        count: "<u>Clear selection</u>",
        disabled: "CalendarPlus",
        note: "Also the people further down. Log interaction needs people you picked, as today.",
        selected: BY_NAME.flatMap(({ people }) => people.map(({ initials }) => initials)),
        title: "Everyone",
        total: TOTAL,
      }),
    ),
  );
}

function stateSection(kit, parts, phone) {
  const detail = (options, ...body) => kit.phone({ ...options, isFit: true }, ...body);
  return kit.section(
    "4. Phone: loading, empty and failed",
    "Each one says what happened and gives one way forward.",
    kit.row(
      phone.page(
        {
          note: "Rows of the real height, so nothing jumps.",
          summary: { action: "", count: '<i class="people-blank"></i>' },
          title: "Loading",
        },
        parts.skeleton(9),
      ),
      kit.phone(
        {
          note: "As today. Search and sort are hidden, there is nothing to find.",
          title: "No people yet",
        },
        phone.bar,
        kit.content({ isCentered: true }, parts.message(EMPTY)),
        kit.searchButton(),
      ),
      phone.page(
        {
          note: "One tap brings everyone back.",
          summary: { action: "", count: "0 people" },
          title: "Nobody found",
          toolState: { query: "Greta" },
        },
        parts.message(NO_MATCH),
      ),
      phone.page(
        {
          note: "Today this says that you have not added any contacts yet.",
          summary: { action: "", count: "0 people" },
          title: "Nobody has the tag",
          toolState: { active: "Filter" },
        },
        parts.message(NO_TAGGED),
      ),
      phone.page(
        {
          note: "The menu and search stay, so you are never stuck.",
          summary: { action: "", count: "" },
          title: "Couldn't load",
        },
        parts.message(FAILED),
      ),
    ),
    kit.label("At the end of the list"),
    kit.row(
      detail(
        { note: "The next people load as you scroll.", title: "Loading more" },
        kit.card(parts.row(GRADY)),
        box("more", kit.spinner(28)),
      ),
      detail(
        { note: "The people above stay.", title: "Couldn't load more" },
        kit.card(parts.row(GRADY)),
        box(
          "more",
          "<p>Couldn't load more people.</p>",
          kit.button({ icon: "Refresh", label: "Retry" }),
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
      phone.page({ theme: "dark", title: "The list" }, parts.list(BY_NAME)),
      phone.picking({
        count: `<u>Select all ${TOTAL}</u>`,
        selected: PICKED,
        theme: "dark",
        title: "Three chosen",
      }),
    ),
  );
}

const phoneSections = [listSection, findSection, selectSection, stateSection, darkSection];

export { createPhone, phoneSections };
