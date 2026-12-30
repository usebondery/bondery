/** Three variants of each section, on a phone and on desktop. */
import { box, emoji } from "../person/parts.mjs";

const DATES = [
  {
    day: "4",
    icon: "📛",
    month: "Jan",
    name: "Name day",
    note: "Send a card",
    remind: "1 day before",
    when: "In 5 days",
  },
  {
    day: "8",
    icon: "💍",
    month: "Jul",
    name: "Anniversary",
    note: "With William",
    remind: "7 days before",
    when: "In 6 months",
  },
  {
    day: "10",
    icon: "🎂",
    month: "Dec",
    name: "Birthday",
    note: "Likes books",
    remind: "7 days before",
    when: "In 11 months",
  },
];
const ADDRESSES = [
  { icon: "🏠", name: "Home", text: "12 St James's Square, London" },
  { icon: "💼", name: "Work", text: "1 Dorset Street, London" },
];
const PEOPLE = [
  { group: "Family", initials: "WK", name: "William King", role: "Spouse" },
  { group: "Family", initials: "BK", name: "Byron King", role: "Child" },
  { group: "Work", initials: "CB", name: "Charles Babbage", role: "Colleague" },
  { group: "Friends", initials: "MS", name: "Mary Somerville", role: "Friend" },
];
const GROUPS = ["Family", "Work", "Friends"];

/** Heading and add button: below the heading on a phone, at its end on desktop. */
const phoneHead = (kit, title, action) =>
  `<b class="facts-title">${title}</b>${kit.buttonStack({ align: "center" }, { icon: "Plus", label: action, tone: "outline" })}`;
const phone = (kit, options, [title, action], ...body) =>
  kit.phone({ isFit: true, ...options }, box("group", phoneHead(kit, title, action), ...body));
const desktop = ({ kit, parts }, options, [title, action], ...body) =>
  kit.desktop(
    options,
    `<div class="facts-desk">${parts.head(title, action)}${body.join("")}</div>`,
  );
const bell = (kit, text) =>
  `<span class="facts-bell">${kit.icon("Bell", { size: 16 })}${text}</span>`;
const cell = (text) => `<span class="facts-cell">${text}</span>`;
const grid = (columns, ...items) =>
  `<div class="facts-grid" style="--columns:${columns}">${items.join("")}</div>`;
const table = (columns, kit, ...rows) =>
  kit.card(
    ...rows.map(
      (cells) =>
        `<div class="facts-row" style="--cells:${columns}">${cells.map(cell).join("")}</div>`,
    ),
  );
const leaf = ({ day, month }) =>
  `<span class="facts-leaf"><em>${month}</em><strong>${day}</strong></span>`;
const map = (kit, height, ...pins) => {
  const marks = pins.map(
    ([left, top]) =>
      `<i style="inset-inline-start:${left}%;inset-block-start:${top}%">${kit.icon("MapPinFilled", { size: 32 })}</i>`,
  );
  return `<div class="person-map facts-map" style="block-size:${height}px">${marks.join("")}</div>`;
};
const BOTH_PINS = [
  [30, 25],
  [62, 45],
];
const ONE_PIN = [[46, 30]];

/** A date with the time that is left. `isStacked` puts the reminder on its own line. */
const nextDate = (kit, parts, date, isStacked) =>
  parts.fact({
    leading: leaf(date),
    text: `<span class="facts-next"${isStacked ? " data-stacked" : ""}>${date.when}${bell(kit, date.remind)}</span>`,
    title: `${date.icon} ${date.name}`,
  });

function dates(kit, parts) {
  const heading = ["Important Dates", "Add date"];
  const row = ({ day, icon, month, name, remind }) =>
    parts.fact({ leading: emoji(icon), text: `${month} ${day} · Notify ${remind}`, title: name });
  const [first, second, third] = DATES;
  const fields = [
    parts.select("Type", `${third.icon} ${third.name}`),
    parts.select("Date", "December 10"),
    kit.field({ label: "Optional note", value: third.note }),
    parts.select("Notify me", third.remind),
  ];
  return kit.section(
    "1. Important dates",
    "Today: one row of five controls that is cut off on a phone.",
    kit.row(
      phone(
        kit,
        { note: "One line per date. A tap opens the form as a sheet.", title: "A. Simple rows" },
        heading,
        kit.card(...DATES.map(row)),
      ),
      phone(
        kit,
        {
          note: "The next date is first, with the time left.",
          title: "B. What comes next (my pick)",
        },
        heading,
        kit.card(...DATES.map((date) => nextDate(kit, parts, date))),
      ),
      phone(
        kit,
        {
          note: "The row opens in the page. No sheet, but the list moves.",
          title: "C. Edit in place",
        },
        heading,
        kit.card(
          row(first),
          row(second),
          `<div class="facts-open">${fields.join("")}${parts.saveCancel()}</div>`,
        ),
      ),
    ),
    desktop(
      { kit, parts },
      { note: "The note gets a column of its own.", title: "A. Simple rows, desktop" },
      heading,
      table(
        "1.2fr 1fr 1.3fr 1.2fr 24px",
        kit,
        ...DATES.map(({ day, icon, month, name, note, remind }) => [
          `${icon} <b>${name}</b>`,
          `${month} ${day}`,
          note,
          bell(kit, remind),
          parts.dots,
        ]),
      ),
    ),
    desktop(
      { kit, parts },
      {
        note: "The same rows become cards, still in order of time.",
        title: "B. What comes next, desktop",
      },
      heading,
      grid(3, ...DATES.map((date) => kit.card(nextDate(kit, parts, date, true)))),
    ),
    desktop(
      { kit, parts },
      {
        note: "Closest to today: the open row has all fields in one line.",
        title: "C. Edit in place, desktop",
      },
      heading,
      kit.card(
        row(first),
        row(second),
        `<div class="facts-open">${grid(4, ...fields)}<div class="person-footer"><span></span>${kit.button({ label: "Cancel" })}${kit.button({ label: "Save", tone: "primary" })}</div></div>`,
      ),
    ),
  );
}

function addresses(kit, parts) {
  const heading = ["Addresses", "Add address"];
  const rows = ADDRESSES.map(({ icon, name, text }) =>
    parts.fact({ leading: emoji(icon), text, title: name }),
  );
  const card = ({ icon, name, text }, height) =>
    kit.card(
      map(kit, height, ...ONE_PIN),
      parts.fact({ leading: emoji(icon), text, title: name }),
      `<div class="facts-buttons">${kit.button({ icon: "Route", label: "Open in maps" })}${kit.button({ icon: "Copy", label: "Copy" })}</div>`,
    );
  const onRequest = ({ icon, name, text }) =>
    `<div class="person-fact">${emoji(icon)}<div><b>${name}</b><p>${text}</p></div><span class="facts-map-button">${kit.icon("Map2", { size: 22 })}</span>${parts.dots}</div>`;
  return kit.section(
    "2. Addresses",
    "Today: the form and the map share one row, so both are cut off on a phone.",
    kit.row(
      phone(
        kit,
        {
          note: "One map with every pin. A tap on a row moves the map to it.",
          title: "A. One map, rows below (my pick)",
        },
        heading,
        kit.card(map(kit, 170, ...BOTH_PINS), ...rows),
      ),
      phone(
        kit,
        { note: "Actions in view. Five addresses are five maps.", title: "B. A card per address" },
        heading,
        ...ADDRESSES.map((address) => card(address, 90)),
      ),
      phone(
        kit,
        {
          note: "Shortest, and fastest to load. The map opens in a sheet.",
          title: "C. Map on request",
        },
        heading,
        kit.card(...ADDRESSES.map(onRequest)),
      ),
    ),
    desktop(
      { kit, parts },
      { note: "The map moves beside the rows, as on today's page.", title: "A. One map, desktop" },
      heading,
      grid(2, kit.card(...rows), kit.card(map(kit, 230, ...BOTH_PINS))),
    ),
    desktop(
      { kit, parts },
      { note: "Two cards in a row.", title: "B. A card per address, desktop" },
      heading,
      grid(2, ...ADDRESSES.map((address) => card(address, 130))),
    ),
    desktop(
      { kit, parts },
      { note: "The map button opens a dialog with the map.", title: "C. Map on request, desktop" },
      heading,
      table(
        "0.6fr 2fr 24px 24px 24px",
        kit,
        ...ADDRESSES.map(({ icon, name, text }) => [
          `${icon} <b>${name}</b>`,
          text,
          kit.icon("Map2"),
          kit.icon("Copy"),
          parts.dots,
        ]),
      ),
    ),
  );
}

function relationships(kit, parts) {
  const heading = ["Relationships", "Add relationship"];
  const row = ({ initials, name, role }) =>
    parts.fact({ leading: parts.face(initials, 42), text: role, title: name });
  const people = (name) => PEOPLE.filter((person) => person.group === name);
  const group = (name) =>
    `<div class="facts-people"><p>${name}</p>${kit.card(...people(name).map(row))}</div>`;
  const portrait = ({ initials, name, role }) =>
    `<div class="facts-portrait">${parts.face(initials, 64)}<b>${name}</b><p>${role}</p></div>`;
  return kit.section(
    "3. Relationships",
    "Today: a sentence with three pickers over three lines. Here a row says who the other person is to Ada.",
    kit.row(
      phone(
        kit,
        {
          note: "Same shape as the dates. A tap opens that person.",
          title: "A. Simple rows (my pick)",
        },
        heading,
        kit.card(...PEOPLE.map(row)),
      ),
      phone(
        kit,
        { note: "Good for big families, long for two people.", title: "B. Grouped" },
        heading,
        ...GROUPS.map(group),
      ),
      phone(
        kit,
        {
          note: "Warm, and quick to scan. No room for dots, so a tap opens a menu.",
          title: "C. Faces",
        },
        heading,
        `<div class="facts-faces">${PEOPLE.map(portrait).join("")}</div>`,
      ),
    ),
    desktop(
      { kit, parts },
      { note: "The rows fill two columns.", title: "A. Simple rows, desktop" },
      heading,
      grid(2, ...PEOPLE.map((person) => kit.card(row(person)))),
    ),
    desktop(
      { kit, parts },
      { note: "One column per group.", title: "B. Grouped, desktop" },
      heading,
      grid(3, ...GROUPS.map(group)),
    ),
    desktop(
      { kit, parts },
      { note: "All faces in one line. A click opens the menu.", title: "C. Faces, desktop" },
      heading,
      `<div class="facts-faces" data-wide>${PEOPLE.map(portrait).join("")}</div>`,
    ),
  );
}

export const variantSections = [dates, addresses, relationships];
export { ADDRESSES, BOTH_PINS, DATES, map, nextDate, PEOPLE, phoneHead };
