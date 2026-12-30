/** Pages that do not exist: three drawings for the website and the docs, and the pages in the app. */
import { artStyles, bounceArt, networkArt, numberArt } from "./not-found/art.mjs";

const OPTIONS = [
  {
    art: bounceArt,
    lead: "The dotted circle is where the ball should be, and the dots show how it got away.",
    name: "A. The ball that bounced away",
    title: "This page rolled away",
  },
  {
    art: numberArt,
    lead: "The zero is a hole, and its ball lies next to the number. People know 404, so it reads fastest.",
    name: "B. The missing zero",
    title: "Page not found",
  },
  {
    art: networkArt,
    lead: "A network of people, as on our graph page, with one place that nobody fills. Closest to what Bondery does.",
    name: "C. The missing connection",
    title: "This link leads nowhere",
  },
];
const DOCS_LINKS = [
  ["Rocket", "Getting started"],
  ["ListCheck", "How-to guides"],
  ["Stack2", "Core concepts"],
];
const SIDEBAR = ["Welcome", ...DOCS_LINKS.map(([, text]) => text), "Getting help", "Changelog"];
const SITE_LINKS = ["Features", "Pricing", "Blog", "Docs"];
const SITE_TEXT = "The address may have a typo, or the page has moved.";
const DOCS_TEXT = "The link may be old. Search the docs, or start here.";
/** Pages in the app. The words are the same for a deleted item and for one of another account. */
const APP_PAGES = [
  {
    bar: "People",
    button: "Go to People",
    note: "Old bookmark, reminder email or link from an assistant.",
    text: "This person may have been deleted or merged, or may belong to another account.",
    title: "Person not found",
  },
  {
    bar: "Groups",
    button: "Go to Groups",
    note: "Today this is the bare 404 without a menu.",
    text: "This group may have been deleted, or may belong to another account.",
    title: "Group not found",
  },
  {
    bar: "Bondery",
    button: "Go to Home",
    note: "Any address that the app does not know.",
    text: "Check the link, or use the menu to find what you need.",
    theme: "dark",
    title: "Page not found",
  },
];
const PHONE_HEIGHT = 720;

export const title = "Page not found: website, docs and app";
export const status = "proposed";

export function render(kit) {
  const brand = `<span class="nf-brand"><span class="wf-bondery"></span>Bondery</span>`;
  const phoneHeader = `<div class="nf-header">${brand}${kit.icon("Menu2", { size: 26 })}</div>`;
  const links = SITE_LINKS.map((text) => `<span>${text}</span>`).join("");
  const wideHeader = `<div class="nf-header">${brand}<div class="nf-nav">${links}</div><span class="nf-login">Login or Sign up</span></div>`;
  const siteButtons = `<div class="nf-actions">${kit.button({ icon: "Home", label: "Back to home", tone: "primary" })}${kit.button({ label: "Contact us" })}</div>`;
  const docsRows = DOCS_LINKS.map(
    ([name, text]) =>
      `<div>${kit.icon(name)}<b>${text}</b>${kit.icon("ChevronRight", { size: 18 })}</div>`,
  ).join("");
  const docsLinks = `<div class="nf-links">${docsRows}</div>`;
  const site = ({ art, title: heading }, size) =>
    `<div class="nf-page">${art(size)}<h4>${heading}</h4><p>${SITE_TEXT}</p>${siteButtons}</div>`;
  const docs = ({ art, title: heading }, size) =>
    `<div class="nf-page">${art(size)}<h4>${heading}</h4><p>${DOCS_TEXT}</p>${kit.search("Search the docs…")}${docsLinks}</div>`;
  const sidebarRows = SIDEBAR.map((text) => `<span>${text}</span>`).join("");
  const sidebar = `<div class="nf-sidebar">${kit.search("Search")}${sidebarRows}</div>`;
  const drawings = OPTIONS.map(({ art, name }) => `<div>${art(260)}<b>${name}</b></div>`).join("");
  const option = (item) =>
    kit.section(
      item.name,
      item.lead,
      kit.row(
        kit.phone(
          { height: PHONE_HEIGHT, note: "Two ways out.", title: "Website" },
          phoneHeader,
          site(item, 300),
        ),
        kit.phone(
          {
            height: PHONE_HEIGHT,
            note: "Search and three links, not only one button.",
            theme: "dark",
            title: "Docs, dark theme",
          },
          phoneHeader,
          docs(item, 250),
        ),
      ),
      kit.desktop({ title: "Website on desktop" }, wideHeader, site(item, 380)),
      kit.desktop(
        { note: "The sidebar stays.", title: "Docs on desktop" },
        wideHeader,
        `<div class="nf-docs">${sidebar}${docs(item, 300)}</div>`,
      ),
    );

  const appPhone = ({ bar, button, note, text, theme, title: heading }) =>
    kit.phone(
      { height: PHONE_HEIGHT, note, theme, title: heading },
      kit.topBar({ title: bar }),
      `<div class="nf-page">${networkArt(250)}<h4>${heading}</h4><p>${text}</p><div class="nf-actions">${kit.button({ label: button, tone: "primary" })}</div></div>`,
      kit.searchButton(),
    );

  return [
    kit.section(
      "The three drawings",
      "The ball moves once in a while here. On the real page it moves once, when the page opens.",
      `<div class="wf-screen nf-compare" data-theme="light">${drawings}</div>`,
    ),
    ...OPTIONS.map(option),
    kit.section(
      "In the app: stay on the page",
      "The menu stays, and one button leads on. The drawing is C here, and it follows your choice.",
      kit.row(...APP_PAGES.map(appPhone)),
      kit.bullets(
        "A missing chat and a wrong settings link get the same page, with “Start a new chat” and “Go to Settings”.",
        "After you delete someone yourself, you go to the list with a short message, as today.",
        "A merged person should open the person that is left. The app does not store that link yet.",
        "If the server fails, the page says so and offers “Retry”. It does not say “not found”.",
      ),
    ),
  ];
}

export const styles = `
.wf-row + .wf-figure { margin-block-start: 22px; }
.nf-compare { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 20px; padding: 22px; border-radius: 18px; }
.nf-compare > div { display: grid; gap: 12px; align-content: end; justify-items: center; font-size: 14px; text-align: center; }
.nf-header { display: flex; align-items: center; justify-content: space-between; padding: 14px 22px; margin: 18px 16px 0; border: 1px solid var(--wf-border); border-radius: 40px; box-shadow: 0 6px 18px rgb(0 0 0 / 6%); }
.nf-brand { display: flex; gap: 10px; align-items: center; font-weight: 600; }
.nf-brand .wf-bondery { inline-size: 32px; block-size: 32px; }
.nf-nav { display: flex; gap: 28px; font-size: 15px; }
.nf-login { padding: 9px 18px; font-size: 14px; font-weight: 600; color: white; background: var(--wf-primary); border-radius: 30px; }
.nf-page { display: flex; flex: 1; flex-direction: column; gap: 14px; align-items: center; justify-content: center; padding: 28px 24px 36px; text-align: center; }
.nf-page h4 { margin-block-start: 14px; }
.wf-phone .nf-page h4 { font-size: 26px; }
.nf-page > p { max-inline-size: 34ch; }
.nf-actions { display: flex; flex-wrap: wrap; gap: 10px; justify-content: center; margin-block-start: 8px; }
.nf-actions .wf-button { min-block-size: 44px; padding-inline: 20px; gap: 10px; }
.nf-page > .wf-search { inline-size: 100%; max-inline-size: 420px; }
.nf-links { display: grid; inline-size: 100%; max-inline-size: 420px; text-align: start; }
.nf-links > div { display: flex; gap: 12px; align-items: center; padding: 12px 4px; }
.nf-links > div + div { border-block-start: 1px solid var(--wf-border); }
.nf-links b { flex: 1; font-weight: 500; }
.nf-docs { display: flex; padding: 22px 20px; }
.nf-sidebar { display: grid; gap: 14px; align-content: start; inline-size: 230px; padding: 12px; font-size: 14px; border: 1px solid var(--wf-border); border-radius: 14px; }
.nf-sidebar span { padding-inline: 8px; }
.wf-desktop .nf-page { min-block-size: 440px; }
${artStyles}
`;
