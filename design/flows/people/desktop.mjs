/** The tablet and desktop screens: the phone row with more columns. */
import { BY_NAME, box, ENGINEERING, TAGGED, TOTAL } from "./parts.mjs";
import { EMPTY, NO_MATCH } from "./phone.mjs";

const NAV = [
  ["Home", "Home"],
  ["Timeline", "Interactions"],
  ["User", "People"],
  ["HeartHandshake", "Keep in touch"],
  ["UsersGroup", "Groups"],
  ["Map2", "Map"],
];
const PICKED = ["AL", "BL", "DR"];

function createDesktop(kit, parts) {
  const nav = NAV.map(
    ([icon, name]) =>
      `<div${name === "People" ? " data-active" : ""}>${kit.icon(icon)}${name}</div>`,
  );
  const sidebar = `<nav class="people-nav wf-hide-narrow"><strong>Bondery</strong>${nav.join("")}</nav>`;
  const header = (isTablet) =>
    box(
      "header",
      `<h4>${kit.icon("User", { size: 26 })}People</h4>`,
      isTablet
        ? `<span class="wf-square">${kit.icon("FileImport", { size: 22 })}</span>`
        : `<div class="wf-hide-narrow">${kit.button({ icon: "FileImport", label: "Import contacts", tone: "outline" })}</div>`,
      kit.button({ icon: "UserPlus", label: "Create person", tone: "primary" }),
    );
  const tools = ({ hasColumns = true, isActive, query } = {}) =>
    box(
      "tools",
      `<div class="wf-input wf-search">${kit.icon("Search")}${
        query ? `<span class="people-query">${query}</span>${kit.icon("X")}` : "Search by name…"
      }</div>`,
      `<div class="people-tool"${isActive ? " data-active" : ""}>${kit.icon("AdjustmentsHorizontal")}<span>Sort and filter</span></div>`,
      hasColumns
        ? `<div class="people-tool wf-hide-narrow">${kit.icon("Columns3")}<span>Columns</span></div>`
        : "",
    );

  const check = (isChecked) =>
    `<span class="people-check"${isChecked ? " data-checked" : ""}>${isChecked ? kit.icon("Check", { size: 14, stroke: 3.4 }) : ""}</span>`;
  const row = (person, selected) => {
    const isChecked = selected.includes(person.initials);
    const channels = person.channels.map((name) => kit.icon(name, { size: 18 })).join("");
    return `<div class="people-wide"${isChecked ? " data-checked" : ""}>${check(isChecked)}${parts.face(person)}${parts.text(person)}<span class="people-place">${person.location}</span><span class="people-last">${person.last}</span><span class="people-channels">${channels}</span><span class="wf-dim">${kit.icon("DotsVertical")}</span></div>`;
  };
  const table = (selected = [], groups = BY_NAME) => {
    const head = `<div class="people-wide" data-head>${check(false)}<span class="people-first">Name</span><span class="people-place">Location</span><span class="people-last">Last interaction</span><span class="people-channels">Contact</span><span></span></div>`;
    return kit.card(
      head,
      ...groups.map(
        ({ people, title }) =>
          box("letter", title) + people.map((person) => row(person, selected)).join(""),
      ),
    );
  };

  const app = (...body) => box("app", sidebar, box("page", ...body));
  return { app, header, row, table, tools };
}

function desktopSection(kit, parts) {
  const desktop = createDesktop(kit, parts);
  const bulk = box(
    "bulk",
    `<b>3 people</b><u class="wf-hide-narrow">Select all ${TOTAL}</u>`,
    box(
      "bulk-actions",
      [
        ["CalendarPlus", "Log interaction"],
        ["UsersPlus", "Edit groups"],
        ["ArrowMerge", "Merge"],
        ["Trash", "Delete"],
      ].map(
        ([icon, name]) =>
          `<span data-icon="${icon}"${icon === "ArrowMerge" ? " data-off" : ""}>${kit.icon(icon, { size: 18 })}<em class="wf-hide-narrow">${name}</em></span>`,
      ),
    ),
    "<u>Done</u>",
  );
  const popover = box(
    "popover",
    parts.sortFields("Name", ["A to Z", "Z to A"], "A to Z"),
    parts.tagFields(["Engineering"]),
    "<u>Reset</u>",
  );
  const plain = parts.summary({ action: "" });
  return kit.section(
    "6. Tablet and desktop: the same row, with more room",
    "Name and headline stay together at every width. More room adds columns to the right, and never cuts one in half.",
    kit.desktop(
      {
        note: "Location, last interaction and ways to reach them join the row. A mouse gets checkboxes and a menu.",
        title: "1280px",
      },
      desktop.app(desktop.header(), desktop.tools(), plain, desktop.table()),
    ),
    kit.desktop(
      {
        note: "The actions take the place of the count, so the list stays where it is. Merge needs exactly two people.",
        title: "Three chosen",
      },
      desktop.app(desktop.header(), desktop.tools(), bulk, desktop.table(PICKED)),
    ),
    kit.desktop(
      {
        note: "The sheet of the phone becomes a menu below its button. Same words, same order.",
        title: "Sort and filter",
      },
      desktop.app(
        desktop.header(),
        desktop.tools({ isActive: true }),
        parts.summary({ action: "", count: "5 people", tags: [ENGINEERING] }),
        desktop.table([], TAGGED),
        popover,
      ),
    ),
    kit.desktop(
      {
        note: "The phone row plus the location. Import shows its icon only, so the page title is no longer covered.",
        title: "820px tablet",
      },
      `<div class="people-tablet">${desktop.app(
        desktop.header(true),
        desktop.tools({ hasColumns: false }),
        parts.summary(),
        parts.list(BY_NAME, { hasPlace: true }),
      )}</div>`,
    ),
    kit.desktop(
      { note: "The same words as on the phone.", title: "Nobody found" },
      desktop.app(
        desktop.header(),
        desktop.tools({ query: "Greta" }),
        parts.summary({ action: "", count: "0 people" }),
        parts.message(NO_MATCH),
      ),
    ),
    kit.desktop({ title: "No people yet" }, desktop.app(desktop.header(), parts.message(EMPTY))),
  );
}

export const desktopSections = [desktopSection];
