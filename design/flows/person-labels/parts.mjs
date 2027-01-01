/** Sample data, the chips on the page and the list that edits them. */
const GROUPS = [
  { color: "#228be6", count: 14, emoji: "🏛️", name: "Royal Society" },
  { color: "#fd7e14", count: 3, emoji: "⚙️", name: "Engine team" },
  { color: "#e64980", count: 8, emoji: "📚", name: "Book club" },
  { color: "#40c057", count: 42, emoji: "🎓", name: "Cambridge" },
  { color: "#fab005", count: 5, emoji: "🏡", name: "Neighbors" },
];
const TAGS = [
  { color: "#228be6", count: 12, name: "Computing" },
  { color: "#40c057", count: 21, name: "Mathematics" },
  { color: "#fd7e14", count: 18, name: "Alumni" },
  { color: "#fab005", count: 9, name: "Community" },
  { color: "#7950f2", count: 0, name: "Investors" },
  { color: "#12b886", count: 1, name: "Mentors" },
];
const MANY_GROUPS = [
  ...GROUPS.slice(0, 3),
  { color: "#7950f2", emoji: "🎼", name: "Friends of the Philharmonic Society of London" },
];
const MANY_TAGS = [
  ...TAGS,
  { color: "#15aabf", name: "Conference in Prague, autumn 2026" },
  { color: "#be4bdb", name: "Press" },
  { color: "#82c91e", name: "Translator" },
];
/** How many the person of the sample is in. */
const ADA_COUNT = 2;
const CLIMBING = { color: "#e64980", count: 1, name: "Climbing" };
const SKELETON_WIDTHS = [150, 118];

const box = (name, ...parts) => `<div class="labels-${name}">${parts.join("")}</div>`;

function countText(count) {
  if (count === 0) {
    return "No people yet";
  }
  return count === 1 ? "1 person" : `${count} people`;
}

function createParts(kit) {
  /** A group has an emoji on its color. A tag has a dot. The shape also tells them apart. */
  const mark = ({ color, emoji }) =>
    emoji
      ? `<span class="labels-emoji" style="--tag:${color}">${emoji}</span>`
      : `<span class="tags-dot" style="--tag:${color}"></span>`;
  const chip = (item) =>
    item.emoji
      ? `<span class="labels-group" style="--tag:${item.color}">${item.emoji}<b>${item.name}</b></span>`
      : `<span class="labels-tag">${mark(item)}<b>${item.name}</b></span>`;
  const more = (count) => `<span class="labels-tag labels-more">+${count} more</span>`;
  const chips = (items, moreCount = 0) =>
    box("chips", ...items.map(chip), moreCount > 0 ? more(moreCount) : "");
  const skeleton = () =>
    box("chips", ...SKELETON_WIDTHS.map((width) => `<i style="inline-size:${width}px"></i>`));

  /**
   * One section of the page. To add, a phone has a button below the heading. To edit, it has a light
   * action at the end of the heading. Desktop has a button there for both.
   */
  const section = (title, action, body) => {
    const isEdit = action.startsWith("Edit");
    const button = kit.buttonStack(
      { align: "center" },
      { icon: isEdit ? "Pencil" : "Plus", label: action, tone: "outline" },
    );
    const light = isEdit
      ? `<span class="labels-edit">${kit.icon("Pencil", { size: 18 })}Edit</span>`
      : "";
    const head = `<div class="labels-head"${isEdit ? " data-edit" : ""}><b>${title}</b>${light}${button}</div>`;
    return box("section", head, body);
  };
  const groups = (items = GROUPS.slice(0, ADA_COUNT)) =>
    section("Groups", "Edit groups", chips(items));
  const tags = (items = TAGS.slice(0, ADA_COUNT), moreCount = 0) =>
    section("Tags", "Edit tags", chips(items, moreCount));

  const check = (isOn) =>
    `<span class="tags-check"${isOn ? " data-checked" : ""}>${isOn ? kit.icon("Check", { size: 16, stroke: 3 }) : ""}</span>`;
  /** A tap on the row adds or removes. The pencil edits the tag or group itself. */
  const row = (item, { isActive, isOn } = {}) =>
    `<div class="labels-row"${isActive ? " data-active" : ""}>${check(isOn)}${mark(item)}<b>${item.name}</b><span class="labels-count">${countText(item.count)}</span><span class="labels-pencil">${kit.icon("Pencil", { size: 18 })}</span></div>`;
  const createRow = (text, isActive) =>
    `<div class="labels-row labels-create"${isActive ? " data-active" : ""}>${kit.icon("Plus", { size: 22 })}<b>${text}</b></div>`;
  const list = (...items) => box("list", ...items);
  /** The first `onCount` items belong to the person. `active` is the row that the keyboard is on. */
  const rows = (items, { active, onCount = ADA_COUNT } = {}) =>
    items.map((item, index) => row(item, { isActive: index === active, isOn: index < onCount }));
  const search = (hint, query) =>
    `<div class="wf-input labels-search"${query === undefined ? "" : " data-focus"}>${kit.icon("Search")}${
      query ? `<span>${query}</span>` : `<span class="wf-dim">${hint}</span>`
    }${query === undefined ? "" : "<i></i>"}</div>`;

  return { chips, createRow, groups, list, row, rows, search, section, skeleton, tags };
}

export { box, CLIMBING, createParts, GROUPS, MANY_GROUPS, MANY_TAGS, TAGS };
