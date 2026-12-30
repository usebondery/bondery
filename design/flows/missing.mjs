/** Pages in the app without content: something is missing, or nothing is there yet. */
import { defs, styles as drawingStyles, missingArt } from "./missing/drawings.mjs";

/** The words are the same for a deleted item and for one of another account. */
const PAGES = [
  {
    art: "person",
    bar: "People",
    button: "Go to People",
    buttonIcon: "User",
    motion: "The photo falls out of the contact card.",
    text: "This person may have been deleted or merged, or may belong to another account.",
    title: "Person not found",
  },
  {
    art: "group",
    bar: "Groups",
    button: "Go to Groups",
    buttonIcon: "UsersGroup",
    motion: "The person in the middle leaves, and an outline stays.",
    text: "This group may have been deleted, or may belong to another account.",
    title: "Group not found",
  },
  {
    art: "chat",
    bar: "Chat",
    button: "Start a new chat",
    buttonIcon: "MessageCirclePlus",
    motion: "The third dot of “typing…” drops out of the bubble.",
    text: "This chat may have been deleted, or may belong to another account.",
    title: "Chat not found",
  },
  {
    art: "page",
    bar: "Bondery",
    button: "Go to Home",
    buttonIcon: "Home",
    motion: "The two links of a chain snap apart.",
    text: "Check the link, or use the menu to find what you need.",
    title: "Page not found",
  },
  {
    art: "settings",
    bar: "Settings",
    button: "Go to Settings",
    buttonIcon: "Settings",
    motion: "The gears turn, get stuck, and the small one slips off.",
    text: "This settings page does not exist.",
    title: "Page not found",
  },
  {
    art: "failed",
    bar: "Groups",
    button: "Retry",
    buttonIcon: "Refresh",
    motion: "The arrow turns twice and stops.",
    text: "Bondery can’t reach the server. Check your connection and try again.",
    title: "This page didn’t load",
  },
];
const EMPTY = {
  art: "interaction",
  bar: "Interactions",
  button: "Log interaction",
  buttonIcon: "CalendarPlus",
  motion: "The page of the calendar comes off, and the day is empty.",
  text: "Write down a call, a coffee or a message, so you remember it next time.",
  title: "No interactions yet",
};
const MOMENTS = [
  ["Start", 0],
  ["0.2 s", 200],
  ["0.4 s", 420],
  ["0.7 s", 700],
  ["End", 1500],
];
const PHONE_HEIGHT = 700;
const SIDEBAR = [
  ["Home", "Home"],
  ["Timeline", "Interactions"],
  ["User", "People"],
  ["HeartHandshake", "Keep in touch"],
  ["UsersGroup", "Groups"],
  ["Map2", "Map"],
];

export const title = "Missing and empty pages in the app";
export const status = "built";

export function render(kit) {
  const body = ({ art, button, buttonIcon, text, title: heading }) =>
    `<div class="mp-page">${missingArt(art)}<h4>${heading}</h4><p>${text}</p>${kit.button({ icon: buttonIcon, label: button, tone: "primary" })}</div>`;
  const phone = (page, { note = page.motion, theme } = {}) =>
    kit.phone(
      { height: PHONE_HEIGHT, note, theme, title: page.title },
      kit.topBar({ title: page.bar }),
      body(page),
      kit.searchButton(),
    );
  const everyPage = [...PAGES, EMPTY];
  const names = ["Person", "Group", "Chat", "Wrong link", "Settings", "Didn’t load", "Interaction"];
  const tiles = everyPage
    .map(({ art }, index) => `<div>${missingArt(art, { size: 112 })}<b>${names[index]}</b></div>`)
    .join("");
  const wall = (theme) => `<div class="wf-screen mp-wall" data-theme="${theme}">${tiles}</div>`;
  const menu = SIDEBAR.map(
    ([name, text]) =>
      `<span data-on="${text === "Groups"}">${kit.icon(name, { size: 18 })}${text}</span>`,
  ).join("");
  const frames = everyPage.map(({ art }, index) => [
    kit.label(names[index], everyPage[index].motion),
    kit.strip(...MOMENTS.map(([name, at]) => missingArt(art, { at, size: 92 }) + name)),
  ]);

  return [
    kit.section(
      "One drawing for each page",
      "The glass and the three purples of the login page. Dots always mark what is gone.",
      defs,
      wall("light"),
      wall("dark"),
    ),
    kit.section(
      "On a phone",
      "The page stays, the menu stays, and one button leads on.",
      kit.row(...PAGES.map((page) => phone(page))),
    ),
    kit.section(
      "Dark theme, and an empty page",
      "Interactions is one of eight empty pages. The others are in the app, in `emptyDrawings.tsx`.",
      kit.row(
        phone(PAGES[0], { note: "The tile keeps its colors.", theme: "dark" }),
        phone(EMPTY),
        phone(EMPTY, { note: "Dark theme.", theme: "dark" }),
      ),
    ),
    kit.section(
      "On desktop",
      "",
      kit.desktop(
        { note: "The sidebar stays, unlike today.", title: "Group not found" },
        `<div class="mp-desktop"><div class="mp-menu"><b><span class="wf-bondery"></span>Bondery</b>${menu}</div>${body(PAGES[1])}</div>`,
      ),
    ),
    kit.section(
      "Frame by frame",
      "Each one takes about a second, plays once when the page opens, and ends on a still picture.",
      ...frames.flat(),
    ),
    kit.section(
      "How they behave",
      "",
      kit.bullets(
        "The button works from the start. Nobody waits for the drawing.",
        "“Didn’t load” plays again after each Retry, so people see that something happens.",
        "With reduced motion switched on, the last picture shows at once.",
        "An interaction opens in a window and has no address, so it needs no “not found” page.",
      ),
    ),
  ];
}

export const styles = `
.wf-row + .wf-figure { margin-block-start: 22px; }
.mp-wall { display: flex; flex-flow: row wrap; gap: 26px 10px; justify-content: center; padding: 26px 16px; border-radius: 18px; }
.mp-wall + .mp-wall { display: flex; flex-flow: row wrap; gap: 26px 10px; justify-content: center; padding: 26px 16px; border-radius: 18px; }
.mp-wall > div { display: grid; inline-size: 165px; gap: 12px; justify-items: center; font-size: 14px; }
.mp-page { display: flex; flex: 1; flex-direction: column; gap: 12px; align-items: center; justify-content: center; padding: 28px 28px 80px; text-align: center; }
.mp-page h4 { margin-block-start: 18px; font-size: 24px; }
.mp-page p { max-inline-size: 34ch; }
.mp-page .wf-button { min-block-size: 44px; gap: 10px; padding-inline: 20px; margin-block-start: 8px; border-radius: 32px; }
.mp-desktop { display: flex; min-block-size: 560px; }
.mp-menu { display: grid; gap: 4px; align-content: start; inline-size: 230px; padding: 16px 12px; font-size: 14px; border-inline-end: 1px solid var(--wf-border); }
.mp-menu b, .mp-menu > span { display: flex; gap: 10px; align-items: center; padding: 8px 10px; border-radius: 8px; }
.mp-menu b { margin-block-end: 12px; font-size: 16px; }
.mp-menu .wf-bondery { inline-size: 30px; block-size: 30px; }
.mp-menu > span[data-on="true"] { color: white; background: var(--wf-primary); }
${drawingStyles}
`;
