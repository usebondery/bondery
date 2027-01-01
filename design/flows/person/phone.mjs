import {
  ADA,
  ALL_CHANNELS,
  aboutFacts,
  box,
  CHANNELS,
  EDIT_TILE,
  emoji,
  LONG,
  MARY,
  MORE_TOOLS,
  NOTE,
  pageTop,
  TOOLS,
} from "./parts.mjs";

function phonePages(kit, parts) {
  return kit.section(
    "1. Phone: read the person",
    "Who it is, how to reach them, when to talk next and what to remember, all before the first scroll.",
    kit.row(
      kit.phone(
        {
          isScrollable: true,
          note: "Only channels that exist. A tap calls, writes or opens.",
          title: "Top of the page",
        },
        ...pageTop(kit, parts),
        parts.personBar,
      ),
      kit.phone(
        {
          isScrollable: true,
          note: "The name moves into the top bar. The tabs stay below it.",
          title: "Interactions, scrolled",
        },
        kit.topBar({ hasBack: true, title: ADA.name }),
        parts.tabs("Interactions", true),
        kit.content({}, parts.logButton, parts.timeline),
        parts.personBar,
      ),
      kit.phone(
        {
          height: 1420,
          note: "All facts as rows. Add and edit are beside each heading. Full length.",
          title: "About",
        },
        kit.topBar({ hasBack: true, title: ADA.name }),
        parts.tabs("About", true),
        kit.content({}, ...aboutFacts(kit, parts)),
        parts.personBar,
      ),
    ),
  );
}

function phoneStates(kit, parts) {
  const duplicate = box(
    "duplicate",
    kit.icon("Users", { size: 24 }),
    "<div><b>Possible duplicate</b><p>Another Ada Lovelace</p></div><span>Review</span>",
  );
  const emptyGroups = [
    ["Important Dates", "Add date"],
    ["Relationships", "Add"],
    ["Tags", "Edit", "Pencil"],
    ["Groups", "Edit", "Pencil"],
    ["Addresses", "Add address"],
  ].map((item) => parts.head(...item));
  const skeleton = box(
    "skeleton",
    ...["face", "name", "line", "line", "tiles", "card", "text", "text", "tabs", "card"].map(
      (name) => `<i data-part="${name}"></i>`,
    ),
  );
  return kit.section(
    "2. Phone: other states of the page",
    "The layout stays the same, so nothing jumps when data arrives or goes away.",
    kit.row(
      kit.phone(
        { note: "One next step, not eight grey icons.", title: "New person, only a name" },
        kit.topBar({ hasBack: true, title: "" }),
        kit.content(
          {},
          parts.identity(MARY),
          kit.buttonStack(
            { align: "center" },
            { icon: "AddressBook", label: "Add contact details", tone: "outline" },
          ),
          parts.keepInTouch({ last: "", status: "Choose how often" }),
          box("group", parts.head("Notes", "Add a note")),
          parts.tabs("Interactions"),
          parts.logButton,
          '<p class="person-none">No interactions yet with this person.</p>',
        ),
        parts.personBar,
      ),
      kit.phone(
        {
          note: "Empty sections are one line each, not an open form.",
          title: "About, empty",
        },
        kit.topBar({ hasBack: true, title: MARY.name }),
        parts.tabs("About", true),
        kit.content(
          {},
          ...emptyGroups,
          parts.head("Preferred Language", "Add"),
          parts.head("Timezone", "Add"),
          parts.head("LinkedIn"),
          kit.buttonStack(
            { align: "center" },
            { icon: "BrandLinkedin", label: "Enrich from LinkedIn…", tone: "outline" },
          ),
        ),
        parts.personBar,
      ),
      kit.phone(
        { note: "The same shapes as the page.", title: "Loading" },
        kit.topBar({ hasBack: true, title: "" }),
        kit.content({}, skeleton),
      ),
      kit.phone(
        {
          isScrollable: true,
          note: "One row below Keep in touch, never above the name.",
          title: "Possible duplicate",
        },
        ...pageTop(kit, parts, duplicate),
        parts.personBar,
      ),
      kit.phone(
        {
          note: "No Keep in touch and no Log interaction, because it is you.",
          title: "Myself",
        },
        kit.topBar({ title: "Myself" }),
        kit.content(
          {},
          parts.identity(ADA, [...CHANNELS, EDIT_TILE]),
          parts.notes("Send the notes on the engine to the printer."),
          parts.tabs("About"),
          ...aboutFacts(kit, parts).slice(0, 1),
          parts.head("Relationships", "Add"),
        ),
        parts.bar("Share", "Id", "BrandLinkedin", "Dots"),
      ),
      kit.phone(
        {
          isFit: true,
          note: "The word says it, not only the color.",
          title: "Keep in touch",
        },
        box(
          "list",
          parts.keepInTouch({ status: "Quarterly · Next due: Feb 18, 2027" }),
          parts.keepInTouch({
            last: "Last interaction: Nov 30, 2026",
            state: "today",
            status: "Monthly · Due today",
          }),
          parts.keepInTouch({
            last: "Last interaction: Dec 11, 2026",
            state: "late",
            status: "Weekly · 12 days late",
          }),
          parts.keepInTouch({
            last: "Last interaction: Nov 12, 2026",
            state: "late",
            status: "Every 45 days · 3 days late",
          }),
        ),
      ),
    ),
  );
}

function phoneSheets(kit, parts) {
  const behind = pageTop(kit, parts);
  const sheet = (options, heading, ...content) =>
    kit.phone({ isScrollable: true, ...options }, ...behind, kit.modal(heading, ...content));
  const candidate = (text) =>
    parts.fact({ hasDots: false, leading: parts.face("AL", 42), text, title: ADA.name });
  return kit.section(
    "3. Phone: edit in a sheet",
    "A form opens only when you ask for it. Save and Cancel are always in the same place.",
    kit.row(
      sheet(
        { note: "Opens from the pencil at the name.", title: "Name and headline" },
        { icon: "User", title: "Edit person" },
        kit.field({ label: "First name", value: "Ada" }),
        kit.field({ label: "Middle name", value: "" }),
        kit.field({ label: "Last name", value: "Lovelace" }),
        kit.field({ label: "Headline", value: ADA.headline }),
        kit.field({ label: "Location", value: ADA.location }),
        parts.saveCancel(),
      ),
      sheet(
        {
          note: "The Edit tile. The one place to add, change or remove a channel.",
          title: "Channels",
        },
        { icon: "AddressBook", title: "Contact Information" },
        parts.group(
          parts.head("Phone", "Add phone"),
          parts.fact({
            leading: emoji("📱"),
            text: "Mobile, preferred",
            title: "+44 20 7946 0018",
          }),
        ),
        parts.group(
          parts.head("Email", "Add email"),
          parts.fact({ leading: emoji("💼"), text: "Work, preferred", title: "ada@example.com" }),
        ),
        parts.group(
          parts.head("Links"),
          parts.fact({ leading: kit.icon("World"), text: "example.com/ada", title: "Website" }),
          ...["LinkedIn", "Instagram", "Facebook", "WhatsApp", "Signal"].map((name) =>
            box(
              "add",
              kit.icon(`Brand${name[0]}${name.slice(1).toLowerCase()}`),
              name,
              "<u>Add</u>",
            ),
          ),
        ),
      ),
      sheet(
        { note: "Replaces a bare 30. Last interaction is edited here too.", title: "How often" },
        { icon: "HeartHandshake", title: "Keep in touch" },
        parts.choices("Quarterly"),
        parts.select("Last interaction", "Nov 20, 2026"),
        parts.saveCancel(),
      ),
      sheet(
        {
          note: "Add date opens the same sheet, empty. Today this row is cut off.",
          title: "Date",
        },
        { icon: "CalendarEvent", title: "Edit date" },
        parts.select("Type", "🎂 Birthday"),
        parts.select("Date", "December 10"),
        box("check", kit.icon("SquareCheckFilled", { size: 24 }), "I don't know the year"),
        kit.field({ label: "Optional note", value: "Likes books" }),
        parts.select("Notify", "7 days before"),
        parts.saveCancel(),
      ),
      sheet(
        {
          note: "Reads as a sentence, so nobody saves it the wrong way round.",
          title: "Relationship",
        },
        { icon: "Users", title: "Edit relationship" },
        parts.select("Ada Lovelace is", "Colleague"),
        parts.select("of", "Charles Babbage"),
        parts.saveCancel(),
      ),
      sheet(
        {
          note: "A tap on the row opens the map app. The dots open this.",
          title: "Address actions",
        },
        { icon: "MapPin", title: "Home" },
        parts.actionList(
          ["Pencil", "Edit"],
          ["Copy", "Copy"],
          ["BrandGoogle", "Open in Google Maps"],
          ["Map", "Open in Mapy.com"],
          ["BrandWaze", "Open in Waze"],
          ["Star", "Set as preferred address"],
          ["Compass", "Set as contact's location"],
          ["Clock", "Set as contact's timezone"],
          ["Trash", "Delete", "danger"],
        ),
      ),
      sheet(
        { note: "Pick a search result, and the map can show it.", title: "Address" },
        { icon: "MapPin", title: "Edit address" },
        kit.field({ label: "Address", value: "12 St James's Square, London" }),
        parts.select("Type", "🏠 Home"),
        parts.saveCancel(),
      ),
      sheet(
        { note: "You see both people before you merge.", title: "Duplicate" },
        { icon: "ArrowMerge", title: "Possible duplicate" },
        kit.card(candidate("ada@example.com"), candidate("Same email, from a CSV import")),
        kit.buttonStack(
          { align: "center" },
          { icon: "Check", label: "Merge", tone: "primary" },
          { icon: "X", label: "Decline" },
        ),
      ),
      kit.phone(
        {
          isScrollable: true,
          note: "The sheet stays open, with everything you typed.",
          title: "Save failed",
        },
        ...behind,
        kit.modal(
          { icon: "CalendarEvent", title: "Edit date" },
          parts.select("Type", "🎂 Birthday"),
          parts.select("Date", "December 10"),
          parts.saveCancel(),
        ),
        kit.toast("Couldn't save the date", "Check your connection and try again."),
      ),
    ),
  );
}

function phoneNotes(kit, parts) {
  const editor = (...below) => [
    box("editor-head", '<b>Notes</b><p>Saved</p><span class="person-done">Done</span>'),
    `<div class="person-editor"><p>${NOTE}</p><p>Bring the 1843 paper.<i></i></p></div>`,
    ...below,
  ];
  return kit.section(
    "4. Phone: write a note",
    "The text gets the screen. The toolbar shows six tools in place of 22, and only while you write.",
    kit.row(
      kit.phone(
        { note: "Saves by itself, as today.", title: "Writing" },
        ...editor(`<div class="person-over-keys">${parts.toolbar(...TOOLS)}</div>`, kit.keyboard()),
      ),
      kit.phone(
        { note: "Every tool of today is still here.", title: "More tools" },
        ...editor(),
        '<div class="wf-shade"></div>',
        kit.modal(
          { icon: "Typography", title: "Format" },
          box("tools", parts.toolbar(...MORE_TOOLS)),
        ),
      ),
    ),
  );
}

function phoneExtremes(kit, parts) {
  return kit.section(
    "5. Phone: small, long and dark",
    "",
    kit.row(
      kit.phone(
        {
          isScrollable: true,
          note: "A long name wraps. Seven channels and Edit take two rows.",
          title: "320px, everything filled in",
          width: 320,
        },
        kit.topBar({ hasBack: true, title: "" }),
        kit.content(
          {},
          parts.identity(LONG, [...ALL_CHANNELS.slice(0, 7), EDIT_TILE]),
          parts.keepInTouch({
            last: "Last interaction: Dec 11, 2026",
            state: "late",
            status: "Weekly · 12 days late",
          }),
          parts.notes(NOTE),
          parts.tabs("Interactions"),
        ),
        parts.personBar,
      ),
      kit.phone(
        { isScrollable: true, note: "The same page.", theme: "dark", title: "Dark theme" },
        ...pageTop(kit, parts),
        parts.personBar,
      ),
      kit.phone(
        { isScrollable: true, note: "The same sheet.", theme: "dark", title: "Dark sheet" },
        ...pageTop(kit, parts),
        kit.modal(
          { icon: "CalendarEvent", title: "Edit date" },
          parts.select("Type", "🎂 Birthday"),
          parts.select("Date", "December 10"),
          parts.select("Notify", "7 days before"),
          parts.saveCancel(),
        ),
      ),
    ),
  );
}

export const phoneSections = [phonePages, phoneStates, phoneSheets, phoneNotes, phoneExtremes];
