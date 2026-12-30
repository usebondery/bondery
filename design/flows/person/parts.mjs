/** Sample data and the parts that only the person page has. */
const RED = "#fa5252";
const BLUE = "#4c6ef5";
const ADA = {
  headline: "Analyst, Analytical Engine",
  initials: "AL",
  location: "London, England",
  name: "Ada Lovelace",
};
const MARY = { initials: "MS", name: "Mary Somerville" };
const LONG = {
  headline: "Mathematician and writer, Analytical Engine",
  initials: "AL",
  location: "St James's, London, England",
  name: "Augusta Ada King, Countess of Lovelace",
};
const CHANNELS = [
  { color: BLUE, icon: "Phone", label: "Call" },
  { color: RED, icon: "Mail", label: "Email" },
  { color: BLUE, icon: "World", label: "Website" },
];
const ALL_CHANNELS = [
  ...CHANNELS,
  { color: "#1971c2", icon: "BrandLinkedin", label: "LinkedIn" },
  { color: "#e64980", icon: "BrandInstagram", label: "Instagram" },
  { color: "#228be6", icon: "BrandFacebook", label: "Facebook" },
  { color: "#2f9e44", icon: "BrandWhatsapp", label: "WhatsApp" },
  { color: "#1098ad", icon: "BrandSignal", label: "Signal" },
];
const EDIT_TILE = { icon: "Pencil", label: "Edit" };
const NOTE = "Met at the Royal Society. Prefers letters to calls. Ask about the Bernoulli program.";
const FREQUENCIES = ["Weekly", "Biweekly", "Monthly", "Quarterly", "Biannually", "Yearly"];
const TOOLS = ["Bold", "H1", "List", "Checkbox", "Link", "Dots"];
const MORE_TOOLS = [
  "Italic",
  "Underline",
  "Strikethrough",
  "ClearFormatting",
  "Palette",
  "PaletteOff",
  "Highlight",
  "H2",
  "H3",
  "Blockquote",
  "SeparatorHorizontal",
  "ListNumbers",
  "Unlink",
  "ArrowBackUp",
  "ArrowForwardUp",
  "Code",
  "Markdown",
];

const box = (name, ...parts) => `<div class="person-${name}">${parts.join("")}</div>`;
const emoji = (value) => `<span class="person-emoji">${value}</span>`;
const small = (text) => `<p class="person-small">${text}</p>`;

/** A paragraph, or nothing without a text. */
const line = (text, state = "ok") => (text ? `<p data-state="${state}">${text}</p>` : "");

/** The parts that only this page has. */
function createParts(kit) {
  const dots = `<span class="person-dots">${kit.icon("Dots", { size: 22 })}</span>`;
  const chevron = `<span class="person-end">${kit.icon("ChevronDown", { size: 18 })}</span>`;
  const face = (initials, size) =>
    `<span class="person-face" style="--face:${size}px">${initials}</span>`;

  const channels = (items) =>
    box(
      "channels",
      ...items.map(
        ({ color, icon, label }) =>
          `<div style="--wf-tile:${color ?? "var(--wf-dimmed)"}"><span>${kit.icon(icon, { size: 24 })}</span>${label}</div>`,
      ),
    );
  const identity = ({ headline, initials, location, name }, items) =>
    box(
      "identity",
      face(initials, 96),
      `<h4>${name}${kit.icon("Pencil", { size: 18 })}</h4>`,
      line(headline),
      line(location),
      items ? channels(items) : "",
    );
  /** `state` colors the status: `today` or `late`. */
  const keepInTouch = ({ last = "Last interaction: Nov 20, 2026", state, status }) =>
    box(
      "touch",
      kit.tile("HeartHandshake"),
      `<div><b>Keep in touch</b>${line(status, state)}${line(last)}</div>`,
      `<span class="wf-dim">${kit.icon("ChevronRight")}</span>`,
    );
  const head = (title, action = "", icon = "Plus") =>
    box(
      "head",
      `<b>${title}</b>`,
      action ? `<span>${kit.icon(icon, { size: 18 })}${action}</span>` : "",
    );
  const notes = (text) =>
    box("group", head("Notes", "Edit", "Pencil"), `<p class="person-note">${text}</p>`);
  const tabs = (active, isStuck) =>
    `<div class="person-tabs"${isStuck ? " data-stuck" : ""}>${["Interactions", "About"]
      .map((name) => `<span${name === active ? " data-active" : ""}>${name}</span>`)
      .join("")}</div>`;
  /** A fact: one tap does the obvious thing, and the dots hold the rest. `isPlain` has no action. */
  const fact = ({ hasDots = true, isPlain, leading, text, title }) => {
    const more = hasDots ? dots : `<span class="wf-dim">${kit.icon("ChevronRight")}</span>`;
    return box("fact", leading, `<div><b>${title}</b>${line(text)}</div>`, isPlain ? "" : more);
  };
  const group = (heading, ...rows) =>
    box("group", heading, rows.length > 0 ? kit.card(...rows) : "");
  const interaction = ({ date, icon, people, title }) =>
    box(
      "event",
      emoji(icon),
      `<div><b>${title}</b><p>${date}</p></div>`,
      kit.avatars(people),
      dots,
    );
  const logButton = kit.buttonStack(
    { align: "center" },
    { icon: "Plus", label: "Log interaction", tone: "outline" },
  );
  const timeline = box(
    "timeline",
    "<p>November 2026</p>",
    interaction({ date: "Nov 20", icon: "☕", people: ["AL", "CB"], title: "Tea with Ada" }),
    interaction({ date: "Nov 4", icon: "📞", people: ["AL"], title: "Call about the engine" }),
    "<p>October 2026</p>",
    interaction({ date: "Oct 12", icon: "✉️", people: ["AL"], title: "Letter on Bernoulli" }),
  );
  const map = box("map", kit.icon("MapPinFilled", { size: 34 }));
  const pills = (color, ...names) =>
    box("pills", ...names.map((name) => `<span style="--tag:${color}">${name}</span>`));
  const select = (label, value) => kit.field({ label, value: `<span>${value}</span>${chevron}` });
  const saveCancel = (label = "Save") =>
    kit.buttonStack({ align: "center" }, { label, tone: "primary" }, { label: "Cancel" });
  const actionList = (...items) =>
    box(
      "actions",
      ...items.map(
        ([icon, label, tone]) =>
          `<div data-tone="${tone ?? ""}">${kit.icon(icon, { size: 22 })}${label}</div>`,
      ),
    );
  const bar = (...icons) =>
    kit.searchButton() +
    box("bar", ...icons.map((name) => `<span>${kit.icon(name, { size: 24 })}</span>`));
  const personBar = bar("CalendarPlus", "UsersPlus", "Share", "Dots");
  const choices = (selected) =>
    box(
      "choices",
      ...[...FREQUENCIES, "Don't keep in touch"].map(
        (name) =>
          `<div class="wf-option"${name === selected ? " data-selected" : ""}><span class="wf-radio"></span>${name}</div>`,
      ),
    );
  const toolbar = (...icons) =>
    box("toolbar", ...icons.map((name) => `<span>${kit.icon(name, { size: 22 })}</span>`));

  return {
    actionList,
    bar,
    channels,
    choices,
    dots,
    face,
    fact,
    group,
    head,
    identity,
    keepInTouch,
    logButton,
    map,
    notes,
    personBar,
    pills,
    saveCancel,
    select,
    tabs,
    timeline,
    toolbar,
  };
}

/** All facts of the About tab, which is also the side column on desktop. */
function aboutFacts(kit, parts) {
  const { fact, group, head } = parts;
  return [
    group(
      head("Important Dates", "Add date"),
      fact({ leading: emoji("🎂"), text: "Notify 7 days before", title: "Birthday, December 10" }),
    ),
    group(
      head("Relationships", "Add"),
      fact({ leading: parts.face("CB", 42), text: "Colleague", title: "Charles Babbage" }),
      fact({ leading: parts.face("MS", 42), text: "Friend", title: "Mary Somerville" }),
    ),
    box(
      "group",
      head("Tags", "Edit", "Pencil"),
      parts.pills("#40c057", "Mathematics", "Computing"),
    ),
    box("group", head("Groups", "Edit", "Pencil"), parts.pills("#228be6", "🏛️ Royal Society")),
    group(
      head("Addresses", "Add address"),
      fact({ leading: emoji("🏠"), text: "12 St James's Square, London", title: "Home" }),
      parts.map,
    ),
    group(
      head("Preferences"),
      fact({
        hasDots: false,
        leading: kit.icon("Language", { size: 24 }),
        text: "English",
        title: "Preferred Language",
      }),
      fact({
        hasDots: false,
        leading: kit.icon("Clock", { size: 24 }),
        text: "London, 14:57 now",
        title: "Timezone",
      }),
    ),
    group(
      head("LinkedIn", "Update", "Refresh"),
      fact({
        isPlain: true,
        leading: kit.icon("Briefcase", { size: 24 }),
        text: "Analytical Engine, since 1842",
        title: "Analyst",
      }),
      fact({
        isPlain: true,
        leading: kit.icon("School", { size: 24 }),
        text: "Private study with Augustus De Morgan",
        title: "Mathematics",
      }),
    ),
    small("Last data update: Nov 2, 2026"),
  ];
}

function pageTop(kit, parts, extra = "") {
  return [
    kit.topBar({ hasBack: true, title: "" }),
    kit.content(
      {},
      parts.identity(ADA, [...CHANNELS, EDIT_TILE]),
      parts.keepInTouch({ status: "Quarterly · Next due: Feb 18, 2027" }),
      extra,
      parts.notes(NOTE),
      parts.tabs("Interactions"),
      parts.logButton,
      parts.timeline,
    ),
  ];
}

export {
  ADA,
  ALL_CHANNELS,
  aboutFacts,
  box,
  CHANNELS,
  createParts,
  EDIT_TILE,
  emoji,
  LONG,
  MARY,
  MORE_TOOLS,
  NOTE,
  pageTop,
  TOOLS,
};
