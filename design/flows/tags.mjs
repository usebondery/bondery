/** The tags page in the settings: a list with people, in place of the pills. */
const TAGS = [
  { color: "#fd7e14", count: 18, name: "Alumni", people: ["AT", "GH", "AK"] },
  { color: "#fab005", count: 9, name: "Community", people: ["BL", "FA", "AK"] },
  { color: "#fa5252", count: 4, name: "Design", people: ["SJ", "HL", "AK"] },
  { color: "#40c057", count: 21, name: "Engineering", people: ["AL", "DR", "AK"] },
  { color: "#228be6", count: 7, name: "Founders", people: ["JB", "SJ", "AK"] },
  { color: "#7950f2", count: 0, name: "Investors", people: [] },
  { color: "#12b886", count: 3, name: "Mentors", people: ["KJ", "MH", "AK"] },
  { color: "#be4bdb", count: 2, name: "Press", people: ["CS", "TB"] },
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
  "#fab005",
  "#fd7e14",
  "#868e96",
];
const SELECTED_SWATCH = "#40c057";
const SETTINGS = [
  { icon: "UserCircle", name: "Profile" },
  { icon: "AdjustmentsHorizontal", name: "Preferences" },
  { icon: "Tag", name: "Tags" },
  { icon: "CreditCard", name: "Subscription" },
  { icon: "Adjustments", name: "Advanced" },
];

const countText = (count) => (count > 0 ? `${count} people` : "No people yet");
const pill = ({ color, name }) => `<span class="tags-pill" style="--tag:${color}">${name}</span>`;

export const title = "Tags page";
export const status = "proposed";

export function render(kit) {
  const topBar = kit.topBar({ hasBack: true, title: "Tags" });
  const create = (tone) =>
    kit.buttonStack({ align: "center" }, { icon: "Plus", label: "Create new tag", tone });
  const swatches = SWATCHES.map(
    (color) =>
      `<span style="--tag:${color}">${color === SELECTED_SWATCH ? kit.icon("Check") : ""}</span>`,
  ).join("");
  const rows = TAGS.map(({ color, count, name, people }) =>
    kit.listRow({
      leading: kit.tile("Tag", color),
      text: countText(count),
      title: name,
      trailing: kit.avatars(people),
    }),
  );
  const tableRows = TAGS.map(
    (tag) =>
      `<tr><td>${pill(tag)}</td><td>${countText(tag.count)}</td><td class="wf-hide-narrow">${kit.avatars(
        tag.people,
        tag.count - tag.people.length,
      )}</td><td>${kit.icon("Pencil")}</td></tr>`,
  ).join("");
  const table = kit.card(
    `<table class="tags-table"><tr><th>Tag</th><th>People</th><th class="wf-hide-narrow"></th><th></th></tr>${tableRows}</table>`,
  );
  const menu = SETTINGS.map(
    ({ icon, name }) =>
      `<div${name === "Tags" ? " data-active" : ""}>${kit.icon(icon)}${name}</div>`,
  ).join("");

  return [
    kit.section(
      "Phone: one row per tag",
      "The whole row is the button. It shows who has the tag, which the pills hide until you open them.",
      kit.row(
        kit.phone(
          {
            isScrollable: true,
            note: "Same add button and rows as Two-way connections.",
            title: "List",
          },
          topBar,
          kit.content({}, create("outline"), kit.search("Search tags"), kit.card(...rows)),
          kit.searchButton(),
        ),
        kit.phone(
          {
            note: "Twelve colors to tap, in place of a hex field. A live preview on top.",
            title: "Edit",
          },
          topBar,
          kit.content({}, create("outline")),
          kit.modal(
            { icon: "Tag", title: "Edit tag" },
            `<div class="tags-preview">${pill({ color: SELECTED_SWATCH, name: "Engineering" })}</div>`,
            kit.field({ label: "Name", value: "Engineering" }),
            `<div class="wf-field"><span>Color</span><div class="tags-swatches">${swatches}</div></div>`,
            kit.field({
              label: "People with this tag",
              value: "Ada Lovelace, Dennis Ritchie, +19",
            }),
            kit.buttonStack(
              { align: "center" },
              { label: "Save", tone: "primary" },
              { icon: "Trash", label: "Delete", tone: "danger" },
              { label: "Cancel" },
            ),
          ),
        ),
        kit.phone(
          { note: "Says what a tag is for, with the one action that helps.", title: "Empty" },
          topBar,
          kit.content(
            { isCentered: true },
            kit.tile("Tags"),
            "<b>No tags yet</b>",
            '<p class="tags-hint">Tags mark what people have in common, like Investors or Alumni.</p>',
            `<div class="tags-create">${create("primary")}</div>`,
          ),
        ),
      ),
    ),
    kit.section(
      "Desktop: the same list, with columns",
      "The count and the avatars move into columns. A row click opens the same editor as a dialog.",
      kit.desktop(
        { title: "Settings, Tags" },
        `<div class="tags-page"><nav class="tags-menu wf-hide-narrow">${menu}</nav><div class="tags-main"><div class="tags-head"><h4>Tags</h4>${create("outline")}</div>${kit.search("Search tags")}${table}</div></div>`,
      ),
      kit.bullets(
        "<b>Search</b> appears from about ten tags. Below that it is noise.",
        "<b>No three dots on a row.</b> There are only two actions, edit and delete, and delete is in the editor.",
        "<b>New tags</b> get the next unused color. Today they get a random one, which can be too pale to read.",
        "<b>Custom colors</b> that people already have stay as they are, shown as a thirteenth swatch.",
      ),
    ),
  ];
}

export const styles = `
.tags-pill {
  padding: 6px 16px;
  font-weight: 600;
  color: color-mix(in srgb, var(--tag) 70%, var(--wf-text));
  background: color-mix(in srgb, var(--tag) 13%, var(--wf-body));
  border: 1px solid color-mix(in srgb, var(--tag) 45%, var(--wf-body));
  border-radius: 99px;
}
.tags-preview { text-align: center; }
.tags-hint { max-inline-size: 300px; }
.tags-create { inline-size: 100%; }
.tags-swatches { display: grid; grid-template-columns: repeat(6, 1fr); gap: 10px 0; justify-items: center; }
.tags-swatches span { display: grid; place-items: center; inline-size: 44px; block-size: 44px; color: #fff; background: var(--tag); border-radius: 50%; }
.tags-page { display: flex; }
.tags-menu { display: grid; flex: none; gap: 4px; align-content: start; inline-size: 220px; padding: 24px 14px; border-inline-end: 1px solid var(--wf-border); }
.tags-menu div { display: flex; gap: 10px; align-items: center; padding: 9px 12px; border-radius: 9px; }
.tags-menu [data-active] { color: var(--wf-accent); background: color-mix(in srgb, var(--wf-primary) 10%, var(--wf-body)); }
.tags-main { display: grid; flex: 1; gap: 18px; min-inline-size: 0; padding: 26px 32px; }
.tags-head { display: grid; grid-template-columns: 1fr minmax(min-content, 220px); align-items: center; }
.tags-table { inline-size: 100%; border-collapse: collapse; }
.tags-table :is(td, th) { padding: 13px 18px; text-align: start; }
.tags-table th { font-size: 14px; font-weight: 500; color: var(--wf-dimmed); }
.tags-table td { border-block-start: 1px solid var(--wf-border); }
`;
