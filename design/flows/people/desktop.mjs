/** The desktop table. It keeps the layout of today, so the board shows what must not change. */
import { BY_NAME, box, TOTAL } from "./parts.mjs";

const NAV = [
  ["Home", "Home"],
  ["Timeline", "Interactions"],
  ["User", "People"],
  ["HeartHandshake", "Keep in touch"],
  ["UsersGroup", "Groups"],
  ["Map2", "Map"],
];
const PICKED = ["AL", "BL", "DR"];
const COLUMNS = ["Headline", "Location", "Last interaction", "Socials"];
const TOOLS = [
  ["Filter", "Filter"],
  ["Eye", "Visible columns"],
  ["ArrowsSort", "Sort"],
];
const BULK = [
  ["CalendarPlus", "Log interaction"],
  ["ArrowMerge", "Merge"],
  ["UsersPlus", "Edit groups"],
  ["Trash", "Delete"],
];

function createDesktop(kit, parts) {
  const nav = NAV.map(
    ([icon, name]) =>
      `<div${name === "People" ? " data-active" : ""}>${kit.icon(icon)}${name}</div>`,
  );
  const sidebar = `<nav class="people-nav wf-hide-narrow"><strong>Bondery</strong>${nav.join("")}</nav>`;
  const header = box(
    "header",
    `<h4>${kit.icon("User", { size: 26 })}People</h4>`,
    `<div class="wf-hide-narrow">${kit.button({ icon: "FileImport", label: "Import contacts", tone: "outline" })}</div>`,
    kit.button({ icon: "UserPlus", label: "Create person", tone: "primary" }),
  );
  const tools = box(
    "tools",
    `<div class="wf-input wf-search">${kit.icon("Search")}Search by name…</div>`,
    TOOLS.map(
      ([icon, name]) =>
        `<div class="people-tool">${kit.icon(icon)}<span class="wf-hide-narrow">${name}</span></div>`,
    ),
  );

  const check = (isChecked) =>
    `<span class="people-check"${isChecked ? " data-checked" : ""}>${isChecked ? kit.icon("Check", { size: 14, stroke: 3.4 }) : ""}</span>`;
  const cells = (values) =>
    values.map((value) => `<span class="wf-hide-narrow">${value}</span>`).join("");
  const row = (person, selected) => {
    const isChecked = selected.includes(person.initials);
    const channels = person.channels.map((channel) => kit.icon(channel, { size: 18 })).join("");
    const name = `<span class="people-name">${parts.face(person)}${person.name}</span>`;
    const values = cells([person.headline, person.location, person.last || "Never"]);
    return `<div class="people-wide"${isChecked ? " data-checked" : ""}>${check(isChecked)}${name}${values}<span class="people-channels wf-hide-narrow">${channels}</span><span class="wf-dim">${kit.icon("DotsVertical")}</span></div>`;
  };
  const table = (selected = []) =>
    box(
      "table",
      `<div class="people-wide" data-head>${check(false)}<span></span>${cells(COLUMNS)}<span></span></div>`,
      BY_NAME.flatMap(({ people }) => people).map((person) => row(person, selected)),
    );

  return (summary, selected) =>
    box("app", sidebar, box("page", header, tools, summary, table(selected)));
}

function desktopSection(kit, parts) {
  const page = createDesktop(kit, parts);
  const bulk = box(
    "bulk",
    `<div><p>3 people selected</p><u>Select all ${TOTAL} people</u></div>`,
    box(
      "bulk-actions",
      BULK.map(
        ([icon, name]) =>
          `<span data-icon="${icon}"${icon === "ArrowMerge" ? " data-off" : ""}>${kit.icon(icon, { size: 18 })}<em class="wf-hide-narrow">${name}</em></span>`,
      ),
    ),
  );
  return kit.section(
    "6. Desktop: stays as it is",
    "The same table, columns, buttons and menus as today. The phone list appears only below 768px.",
    kit.desktop(
      {
        note: "One correction: the count is everyone, not only the 50 people that are loaded.",
        title: "The table",
      },
      page(parts.summary({ action: "", count: `${TOTAL} total people` })),
    ),
    kit.desktop(
      {
        note: "Checkboxes and Shift + click, as today. No press and hold with a mouse.",
        title: "Three chosen",
      },
      page(bulk, PICKED),
    ),
  );
}

function componentSection(kit) {
  return kit.section(
    "7. One table component, extended",
    "The phone list is a part of DataTable, not a second component. A page that does not ask for it looks the same as before.",
    kit.bullets(
      "<b>New: what a phone row shows.</b> A photo, a title, a second line and a value at the end. The page fills these in.",
      "<b>New: a heading between rows.</b> The page gives the heading of a row, such as A or December.",
      "<b>New: select mode.</b> Press and hold, Select and Done. It uses the selection that the table already has, so the bar and all its actions keep working.",
      "<b>Shared as before:</b> search, filter, sort, the action bar and loading more people.",
      "<b>People goes first.</b> Group members and the list beside the map use this table too, and can switch later.",
    ),
  );
}

export const desktopSections = [desktopSection, componentSection];
