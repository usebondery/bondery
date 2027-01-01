/** The tags page in the settings and the tag editor, phone first. */
const TAGS = [
  { color: "#fd7e14", count: 18, name: "Alumni", people: ["AT", "GH", "AK"] },
  { color: "#fab005", count: 9, name: "Community", people: ["BL", "FA", "MK"] },
  { color: "#fa5252", count: 4, name: "Design", people: ["SJ", "HL", "RE"] },
  { color: "#40c057", count: 21, name: "Engineering", people: ["AL", "DR", "KJ"] },
  { color: "#228be6", count: 7, name: "Founders", people: ["JB", "SJ", "TB"] },
  { color: "#7950f2", count: 0, name: "Investors", people: [] },
  { color: "#12b886", count: 3, name: "Mentors", people: ["KJ", "MH", "GH"] },
];
const EXTREME_TAGS = [
  {
    color: "#15aabf",
    count: 1240,
    name: "Conference in Prague, autumn 2026",
    people: ["AL", "DR", "KJ"],
  },
  { color: "#be4bdb", count: 1, name: "Press", people: ["CS"] },
  { color: "#7950f2", count: 0, name: "Investors", people: [] },
  { color: "#8a6d3b", count: 5, name: "Woodworking", people: ["TB", "FA", "BL"] },
];
const SWATCHES = [
  "#fa5252",
  "#e64980",
  "#be4bdb",
  "#7950f2",
  "#4c6ef5",
  "#228be6",
  "#15aabf",
  "#12b886",
  "#40c057",
  "#82c91e",
  "#fab005",
  "#fd7e14",
  "#868e96",
];
const GREEN = "#40c057";
const PINK = "#e64980";
const CUSTOM = "#8a6d3b";
const PEOPLE = [
  { initials: "AL", isTagged: true, name: "Ada Lovelace" },
  { initials: "DR", isTagged: true, name: "Dennis Ritchie" },
  { initials: "KJ", isTagged: true, name: "Katherine Johnson" },
  { initials: "TB", isTagged: true, name: "Tim Berners-Lee" },
  { initials: "AT", name: "Alan Turing" },
  { initials: "BL", name: "Barbara Liskov" },
  { initials: "GH", name: "Grace Hopper" },
];
const MATCHES = [
  { initials: "GH", isTagged: true, name: "Grace Hopper" },
  { initials: "GB", name: "Grady Booch" },
  { initials: "GH", name: "Graydon Hoare" },
];
const SETTINGS = [
  { icon: "UserCircle", name: "Profile" },
  { icon: "AdjustmentsHorizontal", name: "Preferences" },
  { icon: "Tag", name: "Tags" },
  { icon: "CreditCard", name: "Subscription" },
  { icon: "Adjustments", name: "Advanced" },
];
const LEAD = "Mark what people have in common, like Alumni or Investors.";
const SKELETON_WIDTHS = [96, 132, 74, 118, 88];
const ENGINEERING = { color: GREEN, count: 21, name: "Engineering", people: ["AL", "DR", "KJ"] };

const numbers = new Intl.NumberFormat("en");
const dot = (color) => `<span class="tags-dot" style="--tag:${color}"></span>`;

function countText(count) {
  if (count === 0) {
    return "No people yet";
  }
  return count === 1 ? "1 person" : `${numbers.format(count)} people`;
}

/** The parts that the phone and the desktop share. */
function createParts(kit) {
  const tagRow = ({ color, count, name, people }) => {
    const faces = people.length > 0 ? kit.avatars(people) : "";
    return `<div class="tags-row">${dot(color)}<b>${name}</b><span class="tags-count">${countText(count)}</span><span class="tags-faces">${faces}</span><span class="wf-dim">${kit.icon("ChevronRight")}</span></div>`;
  };
  const list = (tags) => kit.card(...tags.map(tagRow));

  const skeleton = () =>
    kit.card(
      ...SKELETON_WIDTHS.map(
        (width) =>
          `<div class="tags-row" data-skeleton><i class="tags-dot"></i><i style="inline-size:${width}px"></i><i class="tags-count" style="inline-size:64px"></i></div>`,
      ),
    );

  const loadFailed = () =>
    kit.card(
      `<div class="tags-failed"><b>Couldn't load your tags</b><p>Check your connection and try again.</p>${kit.button({ icon: "Refresh", label: "Retry" })}</div>`,
    );

  /** Thirteen colors, then the color wheel. It opens the color picker: see the board `person-tags`. */
  const swatches = (selected) => {
    const isCustom = !SWATCHES.includes(selected);
    const customState = isCustom
      ? `data-wheel="custom" style="--tag:${selected}" data-selected`
      : "data-wheel";
    const custom = `<span ${customState}>${isCustom ? kit.icon("Check", { stroke: 3 }) : ""}</span>`;
    const items = SWATCHES.map((color) => {
      const isSelected = color === selected;
      const state = isSelected ? " data-selected" : "";
      return `<span style="--tag:${color}"${state}>${isSelected ? kit.icon("Check", { stroke: 3 }) : ""}</span>`;
    });
    return `<div class="wf-field"><span>Color</span><div class="tags-swatches">${items.join("")}${custom}</div></div>`;
  };

  const peopleField = ({ count, people }) => {
    const value =
      count > 0
        ? `${kit.avatars(people)}<span class="wf-dim">${countText(count)}</span><b>Edit</b>`
        : `<span class="wf-dim">${countText(0)}</span><b>Add people</b>`;
    return `<div class="wf-field"><span>People with this tag</span><div class="tags-people-field">${value}</div></div>`;
  };

  const nameField = ({ color, error, isFocused, name }) => {
    const text = name || '<span class="wf-dim">Tag name</span>';
    const message = error ? `<p class="tags-error">${error}</p>` : "";
    const input = kit.field({ isFocused, label: "Name", value: `${dot(color)}${text}` });
    return `<div${error ? " data-error" : ""}>${input}${message}</div>`;
  };

  const fields = ({ error, isFocused, isLocked, tag }) =>
    `<div class="tags-fields"${isLocked ? " data-locked" : ""}>${nameField({
      color: tag.color,
      error,
      isFocused,
      name: tag.name,
    })}${swatches(tag.color)}${peopleField(tag)}</div>`;

  const personRow = ({ initials, isTagged, name }) =>
    `<div class="tags-person">${kit.avatars([initials])}<span>${name}</span><span class="tags-check"${
      isTagged ? " data-checked" : ""
    }>${isTagged ? kit.icon("Check", { size: 16, stroke: 3 }) : ""}</span></div>`;

  const picker = (people, query) => {
    const search = query
      ? kit.field({ isFocused: true, label: "", value: `${kit.icon("Search")}${query}` })
      : kit.search("Search people");
    return `<div class="tags-picker">${search}<div class="tags-people">${people.map(personRow).join("")}</div></div>`;
  };

  return { fields, list, loadFailed, personRow, picker, skeleton };
}

function createPhone(kit, parts) {
  const bar = kit.topBar({ hasBack: true, title: "Tags" });
  const create = (tone = "outline") =>
    kit.buttonStack({ align: "center" }, { icon: "Plus", label: "Create new tag", tone });
  const lead = `<p>${LEAD}</p>`;
  const page = (options, ...body) =>
    kit.phone(options, bar, kit.content({}, lead, create(), ...body), kit.searchButton());
  const behind = [bar, kit.content({}, lead, create(), parts.list(TAGS))];
  // With the keyboard open, the list would end below it.
  const behindKeyboard = [bar, kit.content({}, lead, create())];

  const editorButtons = (isLoading) =>
    kit.buttonStack(
      { align: "center" },
      { icon: isLoading ? "Check" : undefined, isLoading, label: "Save", tone: "primary" },
      { icon: "Trash", isDisabled: isLoading, label: "Delete", tone: "danger" },
      { isDisabled: isLoading, label: "Cancel" },
    );
  const edit = ({ error, isLoading, tag = ENGINEERING } = {}) =>
    kit.modal(
      { icon: "Tag", title: "Edit tag" },
      parts.fields({ error, isLocked: isLoading, tag }),
      editorButtons(isLoading),
    );
  const createTag = (tag, isFocused) =>
    kit.modal(
      { icon: "TagPlus", title: "Create tag" },
      parts.fields({ isFocused, tag }),
      kit.buttonStack(
        { align: "center" },
        { isDisabled: !tag.name, label: "Create", tone: "primary" },
        { label: "Cancel" },
      ),
    );
  const people = (list, query) =>
    kit.modal(
      { icon: "Users", title: "People with this tag" },
      parts.picker(list, query),
      kit.buttonStack({ align: "center" }, { label: "Done", tone: "primary" }),
    );
  const confirm = () =>
    kit.modal(
      { icon: "Trash", title: "Delete tag?" },
      "<p><b>Engineering</b> will be removed from 21 people. The people stay in Bondery. You can't undo this.</p>",
      `<div class="tags-confirm">${kit.buttonStack(
        { align: "center" },
        { icon: "Trash", label: "Delete tag", tone: "danger" },
        { label: "Cancel" },
      )}</div>`,
    );
  return { bar, behind, behindKeyboard, confirm, create, createTag, edit, lead, page, people };
}

function listSection(kit, parts, phone) {
  return kit.section(
    "1. Phone: the list",
    "One row per tag, with the number of people and up to three faces. Tap a row to edit it.",
    kit.row(
      phone.page(
        {
          isScrollable: true,
          note: "Color, name, people. The whole row is the button.",
          title: "List",
        },
        parts.list(TAGS),
      ),
      phone.page(
        { note: "A long name is cut to one line. Counts stay readable.", title: "Unusual tags" },
        parts.list(EXTREME_TAGS),
      ),
      kit.phone(
        { note: "Says what a tag is for, with the one action that helps.", title: "No tags yet" },
        phone.bar,
        kit.content(
          { isCentered: true },
          kit.tile("Tags"),
          "<b>No tags yet</b>",
          `<p class="tags-hint">${LEAD}</p>`,
          `<div class="tags-wide">${phone.create("primary")}</div>`,
        ),
        kit.searchButton(),
      ),
      phone.page(
        { note: "Rows of the same height, so nothing jumps.", title: "Loading" },
        parts.skeleton(),
      ),
      phone.page(
        { note: "Today this looks the same as having no tags.", title: "Couldn't load" },
        parts.loadFailed(),
      ),
    ),
  );
}

function editorSection(kit, phone) {
  const named = { color: PINK, count: 0, name: "Climbing", people: [] };
  const custom = { color: CUSTOM, count: 5, name: "Woodworking", people: ["TB", "FA", "BL"] };
  const fromPerson = { color: PINK, count: 1, name: "Climbing", people: ["AL"] };
  return kit.section(
    "2. Phone: create and edit",
    "One short drawer: name, color, people. The dot in the name field shows the chosen color.",
    kit.row(
      kit.phone(
        {
          note: "Opens on the name. A color nobody uses yet is already chosen.",
          title: "Create, keyboard open",
        },
        ...phone.behindKeyboard,
        phone.createTag(named, true),
        kit.keyboard(),
      ),
      kit.phone(
        { note: "No keyboard until you tap the name, so all of it is in view.", title: "Edit" },
        ...phone.behind,
        phone.edit(),
      ),
      kit.phone(
        {
          note: "The color wheel becomes a ring around your color. Tap it to change the color.",
          title: "Edit, custom color",
        },
        ...phone.behind,
        phone.edit({ tag: custom }),
      ),
      kit.phone(
        { note: "The error is at the field, where you fix it.", title: "Name already used" },
        ...phone.behind,
        phone.edit({
          error: "A tag with this name already exists.",
          tag: { ...ENGINEERING, name: "Founders" },
        }),
      ),
      kit.phone(
        {
          note: "Same drawer. The name you typed and the person are filled in.",
          title: "From a person",
        },
        kit.topBar({ hasBack: true, title: "Ada Lovelace" }),
        kit.content({}, kit.field({ label: "Tags", value: "Climbing" })),
        phone.createTag(fromPerson),
      ),
    ),
  );
}

function peopleSection(kit, parts, phone) {
  const detail = (options, ...body) => kit.phone({ ...options, isFit: true }, ...body);
  return kit.section(
    "3. Phone: people with this tag",
    "A second step in the same drawer. Done goes back to the tag. Save then stores everything at once.",
    kit.row(
      kit.phone(
        {
          isScrollable: true,
          note: "People with the tag come first. Tap to add or remove.",
          title: "Choose people",
        },
        ...phone.behind,
        phone.people(PEOPLE),
      ),
      kit.phone(
        { note: "The drawer keeps its place above the keyboard.", title: "Search" },
        ...phone.behindKeyboard,
        phone.people(MATCHES, "gra"),
        kit.keyboard(),
      ),
    ),
    kit.label("Inside the list"),
    kit.row(
      detail(
        { note: "While more people load.", title: "Loading more" },
        parts.personRow(PEOPLE[4]),
        `<div class="tags-state">${kit.spinner(28)}</div>`,
      ),
      detail(
        { note: "Nobody matches the search.", title: "No results" },
        '<div class="tags-state"><p>No people found</p></div>',
      ),
      detail(
        { note: "The people above stay in the list.", title: "Couldn't load more" },
        parts.personRow(PEOPLE[4]),
        `<div class="tags-state"><p>Couldn't load more people.</p>${kit.button({ icon: "Refresh", label: "Retry" })}</div>`,
      ),
    ),
  );
}

function savingSection(kit, phone) {
  return kit.section(
    "4. Phone: save and delete",
    "If something fails, the drawer stays open and nothing you typed is lost.",
    kit.row(
      kit.phone(
        { note: "The button shows it. No extra notification.", title: "Saving" },
        ...phone.behind,
        phone.edit({ isLoading: true }),
      ),
      kit.phone(
        { note: "The standard notification.", title: "Couldn't save" },
        ...phone.behind,
        phone.edit(),
        kit.toast("Couldn't save the tag", "Failed to save the tag."),
      ),
      kit.phone(
        {
          note: "Name and color are stored. Save tries the people again.",
          title: "People not saved",
        },
        ...phone.behind,
        phone.edit(),
        kit.toast(
          "Couldn't update the people in Engineering",
          "The name and color are saved. Try to save again.",
        ),
      ),
      kit.phone(
        { note: "Replaces the drawer content. Cancel goes back to the tag.", title: "Delete" },
        ...phone.behind,
        phone.confirm(),
      ),
      kit.phone(
        { note: "The question stays open, to try again.", title: "Couldn't delete" },
        ...phone.behind,
        phone.confirm(),
        kit.toast("Couldn't delete the tag", "Something went wrong. Try again."),
      ),
    ),
  );
}

function darkSection(kit, parts, phone) {
  return kit.section(
    "5. Phone: dark theme",
    "",
    kit.row(
      phone.page({ isScrollable: true, theme: "dark", title: "List" }, parts.list(TAGS)),
      kit.phone({ theme: "dark", title: "Edit" }, ...phone.behind, phone.edit()),
      kit.phone(
        { isScrollable: true, theme: "dark", title: "Choose people" },
        ...phone.behind,
        phone.people(PEOPLE),
      ),
    ),
  );
}

function desktopSection(kit, parts) {
  const menu = SETTINGS.map(
    ({ icon, name }) =>
      `<div${name === "Tags" ? " data-active" : ""}>${kit.icon(icon)}${name}</div>`,
  ).join("");
  const create = kit.button({ icon: "Plus", label: "Create new tag", tone: "outline" });
  const page = (body) =>
    `<div class="tags-page"><nav class="tags-menu wf-hide-narrow">${menu}</nav><div class="tags-main"><div class="tags-head"><div><h4>Tags</h4><p>${LEAD}</p></div>${create}</div>${body}</div></div>`;
  const footer = (start, ...end) =>
    `<div class="tags-footer">${start}<div>${end.join("")}</div></div>`;
  const cancel = kit.button({ label: "Cancel" });
  const save = kit.button({ icon: "Check", label: "Save", tone: "primary" });
  const remove = kit.button({ icon: "Trash", label: "Delete", tone: "danger" });

  return kit.section(
    "6. Desktop: the same list and editor, with more room",
    "The count and the faces line up in columns. The drawer becomes a dialog with the same steps.",
    kit.desktop({ title: "List" }, page(parts.list(TAGS))),
    kit.desktop(
      { note: "Same fields. Delete moves to the start of the footer.", title: "Edit" },
      page(parts.list(TAGS)),
      kit.modal(
        { icon: "Tag", title: "Edit tag" },
        parts.fields({ tag: ENGINEERING }),
        footer(remove, cancel, save),
      ),
    ),
    kit.desktop(
      { note: "Same second step, in the same dialog.", title: "Choose people" },
      page(parts.list(TAGS)),
      kit.modal(
        { icon: "Users", title: "People with this tag" },
        parts.picker(PEOPLE.slice(0, 5)),
        footer("", kit.button({ label: "Done", tone: "primary" })),
      ),
    ),
    kit.desktop(
      { title: "Delete" },
      page(parts.list(TAGS)),
      kit.modal(
        { icon: "Trash", title: "Delete tag?" },
        "<p><b>Engineering</b> will be removed from 21 people. The people stay in Bondery. You can't undo this.</p>",
        `<div class="tags-confirm">${footer(
          "",
          cancel,
          kit.button({ icon: "Trash", label: "Delete tag", tone: "danger" }),
        )}</div>`,
      ),
    ),
    kit.desktop({ title: "Loading" }, page(parts.skeleton())),
    kit.desktop({ title: "Couldn't load" }, page(parts.loadFailed())),
    kit.desktop(
      { title: "No tags yet" },
      page(
        kit.card(
          `<div class="tags-failed">${kit.tile("Tags")}<b>No tags yet</b><p>Create one, then add the people it fits.</p></div>`,
        ),
      ),
    ),
  );
}

function decisionsSection(kit) {
  return kit.section(
    "Why it works this way",
    "",
    kit.bullets(
      "<b>Rows, not pills.</b> Pills hide how many people have a tag, and yellow text on a pale pill is hard to read. Pills stay on person pages.",
      "<b>Thirteen colors, then your own.</b> The color wheel at the end opens the color picker. A new tag gets a color that no other tag has, not a random one.",
      "<b>People get their own step.</b> Today the editor loads 50 people at most, so in a bigger tag you cannot see or remove the rest.",
      "<b>One drawer at a time.</b> People and Delete replace its content, and never open a second one.",
      "<b>No search or sort for tags.</b> The list is short and already goes from A to Z.",
    ),
  );
}

const title = "Tags page";
const status = "proposed";

function render(kit) {
  const parts = createParts(kit);
  const phone = createPhone(kit, parts);
  return [
    listSection(kit, parts, phone),
    editorSection(kit, phone),
    peopleSection(kit, parts, phone),
    savingSection(kit, phone),
    darkSection(kit, parts, phone),
    desktopSection(kit, parts),
    decisionsSection(kit),
  ];
}

const styles = `
.tags-dot { flex: none; inline-size: 14px; block-size: 14px; background: var(--tag); border-radius: 50%; }
.tags-row { display: grid; grid-template-columns: 14px 1fr auto 20px; gap: 0 14px; align-items: center; min-block-size: 68px; padding-inline: 16px; }
.tags-row + .tags-row { border-block-start: 1px solid var(--wf-border); }
.tags-row > .tags-dot { grid-row: 1 / 3; }
.tags-row > b { overflow: hidden; align-self: end; text-overflow: ellipsis; white-space: nowrap; }
.tags-count { grid-row: 2; grid-column: 2; align-self: start; font-size: 14px; color: var(--wf-dimmed); }
.tags-faces { grid-row: 1 / 3; grid-column: 3; }
.tags-row > .wf-dim { grid-row: 1 / 3; grid-column: 4; }
.tags-row i { display: block; block-size: 12px; background: var(--wf-border); border-radius: 99px; }
.tags-row > i:nth-child(2) { align-self: end; margin-block-end: 5px; }
.tags-row > i.tags-count { margin-block-start: 5px; }
.tags-row > i.tags-dot { block-size: 14px; }
.tags-failed { display: grid; gap: 8px; justify-items: center; padding: 28px 20px; text-align: center; }
.tags-failed .wf-button { margin-block-start: 8px; }
.tags-hint { max-inline-size: 300px; }
.tags-wide { inline-size: 100%; }
.tags-fields { display: grid; gap: 16px; }
.tags-fields[data-locked] { opacity: 0.55; }
.tags-swatches { display: grid; grid-template-columns: repeat(7, 1fr); gap: 8px 0; justify-items: center; }
.tags-swatches span { display: grid; place-items: center; inline-size: 44px; block-size: 44px; color: #fff; background: var(--tag); border: 4px solid var(--wf-body); border-radius: 50%; }
.tags-swatches [data-wheel] { --hues: conic-gradient(red, yellow, lime, cyan, blue, magenta, red); background: radial-gradient(circle closest-side, #fff, transparent 85%), var(--hues); }
.tags-swatches [data-wheel="custom"] { background: radial-gradient(circle closest-side, var(--tag) 64%, var(--wf-body) 66% 76%, transparent 78%), var(--hues); }
.tags-swatches [data-selected] { box-shadow: 0 0 0 2px var(--tag); }
.tags-people-field { display: flex; gap: 12px; align-items: center; min-block-size: 44px; }
.tags-people-field > b { margin-inline-start: auto; color: var(--wf-primary); }
[data-error] .wf-input { border-color: #e03131; }
.wf-screen .tags-error { margin-block-start: 6px; font-size: 14px; color: #e03131; }
.tags-picker { display: grid; gap: 8px; }
.tags-picker .wf-field > span:empty { display: none; }
.tags-person { display: flex; gap: 14px; align-items: center; min-block-size: 56px; padding-inline: 12px 4px; }
.tags-check { display: grid; place-items: center; inline-size: 24px; block-size: 24px; margin-inline-start: auto; color: #fff; border: 2px solid var(--wf-border); border-radius: 7px; }
.tags-check[data-checked] { background: var(--wf-primary); border-color: var(--wf-primary); }
.tags-state { display: grid; gap: 12px; justify-items: center; padding: 14px; }
.tags-confirm .wf-button[data-tone="danger"] { color: #fff; background: #e03131; }
.wf-phone .wf-modal .wf-button { border-radius: 99px; }
.wf-phone:has(.wf-keyboard) .wf-modal { inset-block-end: 290px; padding-block-end: 16px; }
.tags-page { display: flex; min-block-size: 330px; }
.wf-desktop:has(.wf-modal) .tags-page { min-block-size: 640px; }
.tags-menu { display: grid; flex: none; gap: 4px; align-content: start; inline-size: 220px; padding: 24px 14px; border-inline-end: 1px solid var(--wf-border); }
.tags-menu div { display: flex; gap: 10px; align-items: center; padding: 9px 12px; border-radius: 9px; }
.tags-menu [data-active] { color: var(--wf-accent); background: color-mix(in srgb, var(--wf-primary) 10%, var(--wf-body)); }
.tags-main { display: grid; flex: 1; gap: 20px; align-content: start; min-inline-size: 0; padding: 26px 32px; }
.tags-head { display: flex; flex-wrap: wrap; gap: 14px; align-items: center; justify-content: space-between; }
.tags-head p { margin-block-start: 6px; }
.wf-desktop .wf-modal { inset: 50% auto auto 50%; inline-size: min(480px, calc(100% - 32px)); padding: 22px; border-radius: 18px; translate: -50% -50%; }
.wf-desktop .wf-button { min-block-size: 42px; padding-block: 6px; }
.tags-footer { display: flex; gap: 10px; justify-content: space-between; }
.tags-footer > div:last-child { display: flex; gap: 10px; margin-inline-start: auto; }
@media (min-width: 621px) {
  .wf-desktop .tags-row { grid-template-columns: 14px 1fr 110px 90px 20px; min-block-size: 58px; }
  .wf-desktop .tags-row > :nth-child(n) { grid-row: 1; align-self: center; margin-block: 0; }
  .wf-desktop .tags-count { grid-column: 3; }
  .wf-desktop .tags-faces { grid-column: 4; }
  .wf-desktop .tags-row > .wf-dim { grid-column: 5; }
}
`;

export { render, status, styles, title };
