/** The add forms and the states. They are the same for every variant. */
import { box } from "../person/parts.mjs";
import { addressCard, flag } from "./addresses.mjs";
import { DATES, dateRow } from "./dates.mjs";
import { PEOPLE } from "./relationships.mjs";
import { phoneHead } from "./shared.mjs";

const RESULTS = [
  { country: "gb", name: "12 St James's Square, London" },
  { country: "gb", name: "12 St James's Street, London" },
  { country: "us", name: "12 St James Avenue, Boston" },
];

function formFields(kit, parts) {
  return {
    address: [
      kit.field({ isFocused: true, label: "Address", value: "12 St Ja" }),
      kit.card(
        ...RESULTS.map(
          ({ country, name }) => `<div class="facts-result">${flag(country)}${name}</div>`,
        ),
      ),
      parts.select("Type", "🏠 Home"),
    ],
    date: [
      parts.select("Type", "🎂 Birthday"),
      parts.select("Date", "December 10"),
      box("check", kit.icon("SquareCheckFilled", { size: 24 }), "I don't know the year"),
      kit.field({ label: "Optional note", value: "Likes books" }),
      parts.select("Notify me", "7 days before"),
    ],
    relationship: [
      parts.select("Person", "Charles Babbage"),
      parts.select("Who are they to Ada?", "Colleague"),
      `<div class="facts-preview">${parts.face("CB", 42)}<div><b>Charles Babbage</b><p>Colleague</p></div></div>`,
    ],
  };
}

const FORMS = [
  {
    heading: "Important Dates",
    icon: "CalendarEvent",
    key: "date",
    note: "One field per line.",
    title: "Add date",
  },
  {
    heading: "Addresses",
    icon: "MapPin",
    key: "address",
    note: "Pick a result, so the row gets its flag and the map its pin.",
    title: "Add address",
  },
  {
    heading: "Relationships",
    icon: "Users",
    key: "relationship",
    note: "Person first, then who they are to Ada. The preview is the row you get.",
    title: "Add relationship",
  },
];

function forms(kit, parts) {
  const fields = formFields(kit, parts);
  const behind = (heading, title) => [
    kit.topBar({ hasBack: true, title: "Ada Lovelace" }),
    parts.tabs("About", true),
    kit.content({}, phoneHead(kit, heading, title)),
  ];
  return kit.section(
    "4. The add form",
    "Edit opens the same form, filled in. Nothing saves before you press Save.",
    kit.row(
      ...FORMS.map(({ heading, icon, key, note, title }) =>
        kit.phone(
          { note, title },
          ...behind(heading, title),
          kit.modal({ icon, title }, ...fields[key], parts.saveCancel()),
        ),
      ),
    ),
    kit.label("Desktop", "The same form as a dialog, with Save at the end."),
    kit.row(
      ...FORMS.map(({ icon, key, title }) =>
        kit.phone(
          { isFit: true, title: `${title}, desktop` },
          box(
            "dialog",
            `<div class="wf-modal-title">${kit.icon(icon, { size: 24 })}${title}${kit.icon("X", { size: 24 })}</div>`,
            ...fields[key],
            box(
              "footer",
              "<span></span>",
              kit.button({ label: "Cancel" }),
              kit.button({ label: "Save", tone: "primary" }),
            ),
          ),
        ),
      ),
    ),
  );
}

function states(kit, parts) {
  const group = (heading, action, ...rows) =>
    box("group", phoneHead(kit, heading, action), kit.card(...rows));
  const picks = (theme) =>
    box(
      "list",
      group("Important Dates", "Add date", ...DATES.map((date) => dateRow(kit, parts, date))),
      group(
        "Relationships",
        "Add relationship",
        ...PEOPLE.map(({ initials, name, role }) =>
          parts.fact({ leading: parts.face(initials, 42), text: role, title: name }),
        ),
      ),
      box("group", phoneHead(kit, "Addresses", "Add address"), addressCard(kit, parts, theme)),
    );
  const empty = (title, action, text) =>
    `<div class="person-group">${phoneHead(kit, title, action)}<p class="person-small">${text}</p></div>`;
  return kit.section(
    "5. Together, and the states",
    "",
    kit.row(
      kit.phone(
        { isFit: true, note: "Relationships are drawn as variant A.", title: "Together" },
        picks("light"),
      ),
      kit.phone(
        { isFit: true, note: "The same, in dark.", theme: "dark", title: "Dark theme" },
        picks("dark"),
      ),
      kit.phone(
        {
          isFit: true,
          note: "Empty is a button and one line. The limit gives its reason.",
          title: "Empty and full",
        },
        box(
          "list",
          empty("Important Dates", "Add date", "No important dates yet."),
          empty("Relationships", "Add relationship", "No relationships yet."),
          empty("Addresses", "Add address", "No addresses added"),
          `<div class="person-group facts-full"><b class="facts-title">Addresses</b>${kit.buttonStack({ align: "center" }, { icon: "Plus", isDisabled: true, label: "Add address", tone: "outline" })}<p class="person-small">Maximum of 5 addresses allowed</p></div>`,
        ),
      ),
    ),
  );
}

export const formSections = [forms, states];
