/** Map pins for imported addresses: saved first, found on the map later, and the misses on Fix & merge. */
const TOTAL = 430;
const PEOPLE = [
  { initials: "AL", name: "Ada Lovelace", text: "12 St James's Square, London" },
  { initials: "CB", name: "Charles Babbage", text: "1 Dorset Street, London" },
  { initials: "MS", name: "Mary Somerville", text: "Burntisland, Fife" },
  { initials: "GB", name: "George Boole", text: "Grenville Place, Cork" },
];
const MISSES = [
  { address: "The cottage by the mill", initials: "MS", name: "Mary Somerville" },
  { address: "Flat 4, old school house", initials: "GB", name: "George Boole" },
  { address: "c/o Royal Institution", initials: "MF", name: "Michael Faraday" },
];

const box = (name, ...parts) => `<div class="pins-${name}">${parts.join("")}</div>`;
const photo = (initials) => `<span class="pins-photo">${initials}</span>`;
const buttons = (kit, ...items) => box("buttons", ...items.map((item) => kit.button(item)));

/** The card in the corner: `statusNotificationTemplate` in the store that LinkedIn enrichment uses. */
function corner(kit, { action, count, done, icon = "MapPin", text, title: heading, tone }) {
  const toneOf = tone ? ` data-tone="${tone}"` : "";
  const close = `<span class="wf-dim">${kit.icon("X", { size: 18 })}</span>`;
  const mark = `<span class="pins-mark"${toneOf}>${kit.icon(icon, { size: 20 })}</span>`;
  const width = `inline-size:${((done ?? 0) / TOTAL) * 100}%`;
  const bar =
    done === undefined ? "" : `<div class="pins-bar"${toneOf}><i style="${width}"></i></div>`;
  const counter = count ? `<span>${count}</span>` : "";
  const head = `<div class="pins-head"><b>${heading}</b>${counter}</div>`;
  const body = [head, bar, text ? `<p>${text}</p>` : "", action ? buttons(kit, action) : ""].join(
    "",
  );
  return `<div class="pins-corner">${mark}<div>${body}</div>${close}</div>`;
}

const running = (kit) =>
  corner(kit, {
    count: `128 of ${TOTAL}`,
    done: 128,
    text: "You can keep working or close Bondery.",
    title: "Finding addresses on the map",
  });
const waiting = (kit) =>
  corner(kit, {
    count: `128 of ${TOTAL}`,
    done: 128,
    icon: "Clock",
    text: "The map service does not answer, so we will try again later. Your addresses are saved.",
    title: "Map pins will come later",
    tone: "wait",
  });
const finished = (kit) =>
  corner(kit, {
    action: { icon: "Map2", label: "Open map" },
    icon: "Check",
    title: `${TOTAL} addresses are on the map`,
    tone: "done",
  });
const finishedWithMisses = (kit) =>
  corner(kit, {
    action: { icon: "MapPinQuestion", label: "Review 14" },
    icon: "Check",
    text: "We could not find 14 addresses. They are saved as you wrote them.",
    title: "416 addresses are on the map",
    tone: "done",
  });
const linkedin = (kit) =>
  corner(kit, {
    count: "7 of 32",
    done: 94,
    icon: "BrandLinkedin",
    text: "Currently enriching: Charles Babbage",
    title: "Enriching from LinkedIn",
  });

const peopleRows = (kit) =>
  PEOPLE.map(({ initials, name, text }) =>
    kit.listRow({ leading: photo(initials), text, title: name }),
  ).join("");

function importEnds(kit) {
  const dialog = (line) =>
    kit.modal(
      { icon: "AddressBook", title: "Import contacts" },
      box(
        "finished",
        `<span class="pins-ok">${kit.icon("CircleCheck", { size: 36, stroke: 1.5 })}</span>`,
        "<h4>412 people imported</h4>",
        line ? `<p>${line}</p>` : "",
      ),
      kit.buttonStack(
        { align: "center" },
        { icon: "Users", label: "View contacts", tone: "primary" },
        { label: "Close" },
      ),
    );
  const page = [kit.topBar({ title: "Settings" }), kit.content({}, peopleRows(kit))];
  return kit.section(
    "1. The import ends, and nobody waits for the map",
    "Every address is saved as the file has it. Finding it on the map starts after that.",
    kit.row(
      kit.phone(
        { note: "One line says what still happens.", title: "Imported" },
        ...page,
        dialog(`We are now finding ${TOTAL} addresses on the map.`),
      ),
      kit.phone(
        {
          note: "Self-hosted without a Mapy key, or no addresses in the file: no line and no card.",
          title: "No map service",
        },
        ...page,
        dialog(""),
      ),
      kit.phone(
        { note: "The card is at the bottom, above the list.", title: "Back in the app" },
        kit.topBar({ title: "People" }),
        kit.content({}, kit.search("Search people"), peopleRows(kit)),
        running(kit),
      ),
    ),
  );
}

function cornerCard(kit) {
  const page = (card) =>
    box("desk", "<h3>People</h3>", kit.search("Search people"), peopleRows(kit), card);
  const state = (options, ...cards) =>
    kit.phone({ isFit: true, width: 400, ...options }, box("states", ...cards));
  return kit.section(
    "2. The card in the corner",
    "The same place and the same card as LinkedIn enrichment. Close hides the card, and the work goes on.",
    kit.desktop(
      {
        note: "The numbers come from the server, so the card is right after a reload and on another device.",
        title: "Working",
      },
      page(running(kit)),
    ),
    kit.row(
      state(
        {
          note: "No error and no button: the user can do nothing about it.",
          title: "Service down",
        },
        waiting(kit),
      ),
      state({ note: "Closes by itself.", title: "All found" }, finished(kit)),
      state(
        { note: "Stays until the user closes it or opens the review.", title: "Some not found" },
        finishedWithMisses(kit),
      ),
      state(
        { note: "Two cards at most.", title: "Together with LinkedIn" },
        linkedin(kit),
        running(kit),
      ),
      state({ theme: "dark", title: "Dark" }, running(kit), finishedWithMisses(kit)),
    ),
  );
}

function missCard(kit, { address, initials, name }) {
  return `<div class="pins-miss">${photo(initials)}<div><b>${name}</b><p>${address}</p></div>${buttons(kit, { label: "Keep as is" }, { icon: "MapPin", label: "Find it", tone: "outline" })}</div>`;
}

/** One card for all misses, so that 200 of them do not bury the duplicates. */
function missesCard(kit, count) {
  return `<div class="pins-group"><div class="pins-badge">${kit.icon("MapPinQuestion", { size: 16 })}Not on the map</div><div class="pins-group-head"><b>${count} addresses could not be found</b>${buttons(kit, { label: "Keep all as is" })}</div>${MISSES.map((miss) => missCard(kit, miss)).join("")}<div class="pins-more">Show ${count - MISSES.length} more</div></div>`;
}

function duplicateCard(kit) {
  return `<div class="pins-group" data-tone="merge"><div class="pins-badge">${kit.icon("Users", { size: 16 })}Possible duplicate</div><div class="pins-pair"><span>${photo("AL")}Ada Lovelace</span><small>merge with</small><span>${photo("AK")}Ada King</span></div>${buttons(kit, { icon: "EyeOff", label: "Hide" }, { icon: "ArrowMerge", label: "Merge", tone: "primary" })}</div>`;
}

function review(kit) {
  const phonePage = [
    kit.topBar({ title: "Fix & merge" }),
    kit.content({}, duplicateCard(kit), missesCard(kit, 14)),
  ];
  const suggestion = (isSelected, name, text) => kit.option({ isSelected, text, title: name });
  const find = kit.modal(
    { icon: "MapPin", title: "Find the address" },
    "<p>Saved for Mary Somerville: <b>The cottage by the mill</b></p>",
    kit.field({ isFocused: true, label: "Search the map", value: "Burntisland" }),
    suggestion(true, "Burntisland", "Fife, United Kingdom"),
    suggestion(false, "Burntisland Road", "Kinghorn, United Kingdom"),
    kit.buttonStack(
      { align: "center" },
      { icon: "MapPin", label: "Put the pin here", tone: "primary" },
      { label: "Cancel" },
    ),
  );
  return kit.section(
    "3. Not found: a list on Fix & merge",
    "Duplicates stay first. The misses share one card, and the person page shows no warning.",
    kit.desktop(
      {
        note: "Keep as is removes the row for good. The address stays on the person.",
        title: "Fix & merge",
      },
      box("desk", "<h3>Fix & merge</h3>", duplicateCard(kit), missesCard(kit, 14)),
    ),
    kit.row(
      kit.phone(
        { isScrollable: true, note: "The buttons go below the address.", title: "Phone" },
        ...phonePage,
      ),
      kit.phone(
        {
          note: "The pin gets a place. The text that the user wrote does not change.",
          title: "Find it",
        },
        ...phonePage.slice(0, 1),
        find,
      ),
      kit.phone(
        { isScrollable: true, theme: "dark", title: "Dark" },
        kit.topBar({ title: "Fix & merge" }),
        kit.content({}, missesCard(kit, 14)),
      ),
    ),
  );
}

function elsewhere(kit) {
  const map = kit.image("person-facts/map-phone.png", "Map of London with two pins");
  return kit.section(
    "4. The same facts on the map and on the person",
    "The map says why somebody is not there yet. The person page stays calm.",
    kit.row(
      kit.phone(
        {
          isFit: true,
          note: "The line goes away when the work is done.",
          title: "Map, still working",
        },
        box(
          "map",
          map,
          `<div class="pins-line">${kit.icon("MapPin", { size: 18 })}302 addresses are not on the map yet</div>`,
        ),
      ),
      kit.phone(
        { isFit: true, note: "Opens the review.", title: "Map, some not found" },
        box(
          "map",
          map,
          `<div class="pins-line">${kit.icon("MapPinQuestion", { size: 18 })}14 addresses could not be found<b>Review</b></div>`,
        ),
      ),
      kit.phone(
        {
          isFit: true,
          note: "Waiting or not found: the address looks like every other one. No badge.",
          title: "Person",
        },
        kit.content(
          {},
          "<h4>Addresses</h4>",
          kit.card(
            kit.listRow({
              leading: '<span class="pins-emoji">🏠</span>',
              text: "The cottage by the mill",
              title: "Home",
            }),
          ),
        ),
      ),
    ),
  );
}

export const title = "Map pins for imported addresses";
export const status = "proposed";

export function render(kit) {
  return [importEnds(kit), cornerCard(kit), review(kit), elsewhere(kit)];
}

export const styles = `
.pins-photo { display: grid; flex: none; place-items: center; inline-size: 40px; block-size: 40px; font-size: 14px; font-weight: 600; color: var(--wf-accent); background: color-mix(in srgb, var(--wf-primary) 14%, var(--wf-body)); border-radius: 50%; }
.pins-emoji { font-size: 24px; }
.pins-finished { display: grid; gap: 10px; justify-items: center; padding: 8px 0 14px; text-align: center; }
.pins-ok { display: grid; place-items: center; inline-size: 64px; block-size: 64px; color: #2f9e44; background: color-mix(in srgb, #40c057 15%, var(--wf-body)); border-radius: 50%; }
.pins-corner { display: flex; gap: 12px; align-items: flex-start; padding: 14px; background: var(--wf-body); border: 1px solid var(--wf-border); border-radius: 12px; box-shadow: 0 8px 24px rgb(0 0 0 / 16%); }
.pins-corner > div { display: grid; flex: 1; gap: 8px; min-inline-size: 0; }
.pins-corner p { font-size: 14px; }
.pins-mark { display: grid; flex: none; place-items: center; inline-size: 34px; block-size: 34px; color: #1c7ed6; background: color-mix(in srgb, #228be6 15%, var(--wf-body)); border-radius: 50%; }
.pins-mark[data-tone="done"] { color: #2f9e44; background: color-mix(in srgb, #40c057 15%, var(--wf-body)); }
.pins-mark[data-tone="wait"] { color: var(--wf-dimmed); background: var(--wf-muted); }
.pins-head { display: flex; flex-wrap: wrap; gap: 2px 12px; justify-content: space-between; }
.pins-head span { font-size: 14px; color: var(--wf-dimmed); }
.pins-bar { block-size: 8px; overflow: hidden; background: var(--wf-muted); border-radius: 99px; }
.pins-bar i { display: block; block-size: 100%; background: #228be6; border-radius: 99px; }
.pins-bar[data-tone="wait"] i { background: #adb5bd; }
.pins-buttons { display: flex; flex-wrap: wrap; gap: 8px; }
.pins-buttons .wf-button { inline-size: auto; min-block-size: 40px; padding: 6px 14px; font-size: 15px; }
.wf-phone > .pins-corner { position: absolute; inset-block-end: 16px; inset-inline: 12px; }
.pins-states { display: grid; gap: 12px; padding: 16px; }
.pins-desk { position: relative; display: grid; gap: 14px; align-content: start; min-block-size: 520px; padding: 24px 32px; }
.pins-desk > .pins-corner { position: absolute; inset-block-end: 20px; inset-inline-end: 20px; inline-size: min(400px, calc(100% - 40px)); }
.pins-group { display: grid; gap: 12px; padding: 16px; border: 1px solid var(--wf-border); border-inline-start: 3px solid #228be6; border-radius: 12px; }
.pins-group[data-tone="merge"] { border-inline-start-color: #fab005; }
.pins-badge { display: flex; gap: 6px; align-items: center; font-size: 14px; font-weight: 600; color: #1c7ed6; }
.pins-group[data-tone="merge"] .pins-badge { color: #e67700; }
.pins-group-head, .pins-miss { display: flex; gap: 12px; align-items: center; }
.pins-group-head { justify-content: space-between; }
.pins-miss { padding-block-start: 12px; border-block-start: 1px solid var(--wf-border); }
.pins-miss > div:nth-child(2) { flex: 1; min-inline-size: 0; }
.pins-miss p { font-size: 15px; }
.pins-more { font-weight: 500; color: var(--wf-accent); text-align: center; }
.pins-pair { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: center; }
.pins-pair span { display: flex; gap: 8px; align-items: center; font-weight: 500; }
.pins-pair .pins-photo { display: grid; gap: 0; inline-size: 30px; block-size: 30px; font-size: 12px; }
.pins-pair small { color: var(--wf-dimmed); }
.wf-phone .pins-group-head, .wf-phone .pins-miss { flex-wrap: wrap; }
.wf-phone .pins-miss .pins-buttons { inline-size: 100%; }
.wf-phone .pins-miss .wf-button { flex: 1; min-block-size: 44px; }
.pins-map .wf-image { display: block; inline-size: 100%; }
.pins-line { display: flex; gap: 8px; align-items: center; padding: 14px 16px; font-size: 15px; }
.pins-line b { margin-inline-start: auto; color: var(--wf-accent); }
@media (max-width: 620px) {
  .pins-desk { min-block-size: 620px; padding: 16px; }
  .pins-desk .pins-miss, .pins-desk .pins-group-head { flex-wrap: wrap; }
}
`;
