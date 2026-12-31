/** The phone screens: the list, find, select and the states. */
import {
  BY_INTERACTION,
  BY_NAME,
  box,
  ENGINEERING,
  GRACE,
  GRADY,
  TAGGED,
  TOTAL,
  UNUSUAL,
} from "./parts.mjs";

const PICKED = ["AL", "BL", "DR"];
const NAME_DIRECTIONS = ["A to Z", "Z to A"];
const DATE_DIRECTIONS = ["Newest first", "Oldest first"];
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
  actions: [
    { icon: "UserPlus", label: "Create “Greta”", tone: "primary" },
    { icon: "X", label: "Clear search", tone: "outline" },
  ],
  icon: "Search",
  text: "Check the spelling, or add this person now.",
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
  const tools = ({ isActive, isFocused, query } = {}) =>
    box(
      "tools",
      `<div class="wf-input wf-search"${isFocused ? " data-focus" : ""}>${kit.icon("Search")}${
        query ? `<span class="people-query">${query}</span>${kit.icon("X")}` : "Search by name…"
      }</div>`,
      `<span class="wf-square"${isActive ? " data-active" : ""}>${kit.icon("AdjustmentsHorizontal", { size: 24 })}</span>`,
    );
  const add = `<span class="people-add">${kit.icon("UserPlus", { size: 28 })}</span>`;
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
      ["CalendarPlus", "UsersPlus", "Trash", "DotsVertical"].map(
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
        parts.list(BY_NAME, { isPicking: true, selected }),
      ),
      total > 0 && actionBar(total, disabled),
    );
  const arrange = ({ direction, directions, sort, tags }) =>
    kit.modal(
      { icon: "AdjustmentsHorizontal", title: "Sort and filter" },
      parts.sortFields(sort, directions, direction),
      parts.tagFields(tags),
      kit.buttonStack(
        { align: "center" },
        { label: "Done", tone: "primary" },
        { isDisabled: !tags && sort === "Name", label: "Reset" },
      ),
    );
  return { actionBar, add, arrange, bar, page, picking, tools };
}

function listSection(kit, parts, phone) {
  return kit.section(
    "1. Phone: the list",
    "A row says who the person is, and the whole row opens them. Fewer rows fit than today, but two people with one name no longer look the same.",
    kit.row(
      phone.page(
        {
          note: "Name, then what they do. Letters help you scan. No checkbox and no dots on each row.",
          title: "The list",
        },
        parts.list(BY_NAME),
      ),
      phone.page(
        {
          note: "The headings become months, and each row shows its date. Nobody is left out.",
          summary: { count: `${TOTAL} people` },
          title: "Sorted by last interaction",
          toolState: { isActive: true },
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
    "2. Phone: find someone",
    "Search is one tap. Sort and tags share one button, because both are rare and both change the same list.",
    kit.row(
      kit.phone(
        {
          isScrollable: true,
          note: "The best match is on top. The count follows what you type.",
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
      kit.phone(
        {
          note: "Four things to sort by and a direction, not a list of eight. The page changes as you tap.",
          title: "Sort and filter",
        },
        phone.bar,
        kit.content({}, phone.tools(), parts.summary()),
        phone.arrange({ direction: "A to Z", directions: NAME_DIRECTIONS, sort: "Name" }),
      ),
      kit.phone(
        {
          note: "The direction speaks the language of the choice: names or dates.",
          title: "Both in use",
        },
        phone.bar,
        kit.content(
          {},
          phone.tools({ isActive: true }),
          parts.summary({ count: "5 people", tags: [ENGINEERING] }),
        ),
        phone.arrange({
          direction: "Newest first",
          directions: DATE_DIRECTIONS,
          sort: "Last interaction",
          tags: ["Engineering"],
        }),
      ),
      phone.page(
        {
          note: "You see which tag is on, and one tap removes it. The list does not move.",
          summary: { count: "5 people", tags: [ENGINEERING] },
          title: "Filtered",
          toolState: { isActive: true },
        },
        parts.list(TAGGED),
      ),
    ),
  );
}

function selectSection(kit, parts, phone) {
  const actions = [
    ["ArrowMerge", "Merge", "Select exactly two people"],
    ["CalendarPlus", "Log interaction"],
    ["UsersPlus", "Edit groups"],
    ["Trash", "Delete"],
  ].map(
    ([icon, name, reason = ""]) =>
      `<div${reason ? " data-off" : ""}${icon === "Trash" ? " data-danger" : ""}>${kit.icon(icon, { size: 24 })}<span>${name}<small>${reason}</small></span></div>`,
  );
  return kit.section(
    "3. Phone: work on several people",
    "Tap Select, or press and hold a row. The photo turns into the checkbox, so no row moves.",
    kit.row(
      phone.picking({
        count: "Select people",
        note: "The floating buttons leave. A tap on a row now selects it.",
        title: "Select",
      }),
      phone.picking({
        count: `<u>Select all ${TOTAL}</u>`,
        note: "The bar we have today: three actions, then all of them.",
        selected: PICKED,
        title: "Three chosen",
      }),
      kit.phone(
        { note: "An action that can't run says why.", title: "All actions" },
        phone.bar,
        kit.content({}, phone.tools(), parts.summary({ action: "Done", count: "3 people" })),
        kit.modal({ icon: "Users", title: "3 people selected" }, box("actions", actions)),
      ),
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
          note: "The name you typed is already filled in.",
          summary: { action: "", count: "0 people" },
          title: "Nobody found",
          toolState: { query: "Greta" },
        },
        parts.message(NO_MATCH),
      ),
      phone.page(
        {
          note: "Today this says that you have not added any contacts yet.",
          summary: {
            action: "",
            count: "0 people",
            tags: [{ color: "#7950f2", name: "Investors" }],
          },
          title: "Nobody has the tag",
          toolState: { isActive: true },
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
      kit.phone(
        { theme: "dark", title: "Sort and filter" },
        phone.bar,
        kit.content({}, phone.tools(), parts.summary()),
        phone.arrange({
          direction: "Newest first",
          directions: DATE_DIRECTIONS,
          sort: "Last interaction",
          tags: ["Engineering"],
        }),
      ),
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

export { createPhone, EMPTY, NO_MATCH, phoneSections };
