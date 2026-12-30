import {
  ADA,
  aboutFacts,
  box,
  CHANNELS,
  EDIT_TILE,
  emoji,
  MORE_TOOLS,
  NOTE,
  TOOLS,
} from "./parts.mjs";

const NAV = [
  { icon: "Home", name: "Home" },
  { icon: "Timeline", name: "Interactions" },
  { icon: "User", name: "People" },
  { icon: "HeartHandshake", name: "Keep in touch" },
  { icon: "UsersGroup", name: "Groups" },
  { icon: "Map2", name: "Map" },
];

function desktopPages(kit, parts) {
  const nav = NAV.map(
    ({ icon, name }) =>
      `<div${name === "People" ? " data-active" : ""}>${kit.icon(icon)}${name}</div>`,
  );
  const sidebar = `<nav class="person-nav wf-hide-narrow"><strong>Bondery</strong>${nav.join("")}</nav>`;
  const header = box(
    "header",
    `<span class="wf-square">${kit.icon("ArrowLeft", { size: 24 })}</span><h4>Person's details</h4><span class="wf-square">${kit.icon("DotsVertical", { size: 24 })}</span>`,
  );
  const touch = parts.keepInTouch({ status: "Quarterly · Next due: Feb 18, 2027" });
  const person = parts.identity(ADA, [...CHANNELS, EDIT_TILE]);
  const interactions = box("group", parts.head("Interactions", "Log interaction"), parts.timeline);
  const main = box("main", parts.notes(NOTE), interactions);
  return kit.section(
    "6. Desktop: the two tabs become two columns",
    "Who the person is stays on the left. What you know and what happened gets the wide side.",
    kit.desktop(
      { note: "Same rows, same words, no tabs. Nothing is hidden.", title: "1280px" },
      box(
        "app",
        sidebar,
        box(
          "page",
          header,
          box("columns", box("side", person, touch, ...aboutFacts(kit, parts)), main),
        ),
      ),
    ),
    kit.desktop(
      {
        note: "Below 840px of content there is one column, with the tabs. The photo moves beside the name.",
        title: "1000px window",
      },
      box(
        "app person-narrow",
        sidebar,
        box(
          "page",
          header,
          box("beside", person),
          touch,
          parts.notes(NOTE),
          parts.tabs("Interactions"),
          parts.head("", "Log interaction"),
          parts.timeline,
        ),
      ),
    ),
  );
}

function desktopEditing(kit, parts) {
  const crop = (options, ...content) =>
    kit.phone({ isFit: true, width: 590, ...options }, ...content);
  return kit.section(
    "7. Desktop: editing",
    "Notes open in place. Facts open the same form as on a phone, as a dialog.",
    kit.row(
      crop(
        { note: "A click on the text starts writing. All tools fit here.", title: "Notes" },
        box("head", "<b>Notes</b><p>Saved</p>"),
        box(
          "inplace",
          parts.toolbar(...TOOLS.slice(0, 5), ...MORE_TOOLS),
          `<div class="person-editor"><p>${NOTE}</p><p>Bring the 1843 paper.<i></i></p></div>`,
        ),
      ),
      crop(
        { note: "The dots open a menu in place of a sheet.", title: "Address menu" },
        parts.group(
          parts.head("Addresses", "Add address"),
          parts.fact({
            leading: emoji("🏠"),
            text: "12 St James's Square, London",
            title: "Home",
          }),
        ),
        box(
          "menu",
          parts.actionList(
            ["Pencil", "Edit"],
            ["Copy", "Copy"],
            ["MapPinSearch", "Show on map"],
            ["Adjustments", "Set as…"],
            ["Route", "Open in…"],
            ["Trash", "Delete", "danger"],
          ),
        ),
      ),
      crop(
        { note: "Two fields side by side. Save is at the end.", title: "Edit date" },
        box(
          "dialog",
          `<div class="wf-modal-title">${kit.icon("CalendarEvent", { size: 24 })}Edit date${kit.icon("X", { size: 24 })}</div>`,
          box(
            "two",
            parts.select("Type", "🎂 Birthday"),
            parts.select("Date", "December 10"),
            kit.field({ label: "Optional note", value: "Likes books" }),
            parts.select("Notify", "7 days before"),
          ),
          box("check", kit.icon("SquareCheckFilled", { size: 24 }), "I don't know the year"),
          box(
            "footer",
            "<span></span>",
            kit.button({ label: "Cancel" }),
            kit.button({ label: "Save", tone: "primary" }),
          ),
        ),
      ),
    ),
    kit.bullets(
      "<b>One tap does the obvious thing.</b> A channel calls or writes, a relationship opens that person, a date opens its form, an address opens the map app. The dots hold the rest.",
      "<b>Two tabs, not four.</b> Tags, groups and LinkedIn are facts about the person, so they are in About. Old links to those tabs open About at the right place.",
      "<b>Nothing is made up.</b> Without a language or timezone the page says Add. Today it shows English and UTC.",
      "<b>Sheets have Save.</b> Half a date is not valid, so it must not save by itself. Notes, tags and groups keep saving by themselves.",
      "<b>Deleting asks first,</b> because it cannot be undone.",
    ),
  );
}

export const desktopSections = [desktopPages, desktopEditing];
