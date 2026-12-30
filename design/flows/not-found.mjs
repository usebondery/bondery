/** Pages that do not exist: the website and the docs. `missing.mjs` has the pages in the app. */
import { artStyles, chatArt } from "./not-found/art.mjs";

const HEADING = "This page left us on read";
const SITE_TEXT = "We said hi. No reply. The address may have a typo, or the page has moved.";
const DOCS_LINKS = [
  ["Rocket", "Getting started"],
  ["ListCheck", "How-to guides"],
  ["Server", "Self-hosting"],
];
const SIDEBAR = [
  "Welcome",
  "Getting started",
  "Apps",
  "How-to guides",
  "Core concepts",
  "Changelog",
];
const SITE_LINKS = ["Features", "Pricing", "Blog", "Docs"];
const DOCS_TEXT = "The link may be old. Search the docs, or start here.";
const PHONE_HEIGHT = 720;

export const title = "Page not found: website and docs";
export const status = "built";

export function render(kit) {
  const brand = `<span class="nf-brand"><span class="wf-bondery"></span>Bondery</span>`;
  const phoneHeader = `<div class="nf-header">${brand}${kit.icon("Menu2", { size: 26 })}</div>`;
  const links = SITE_LINKS.map((text) => `<span>${text}</span>`).join("");
  const wideHeader = `<div class="nf-header">${brand}<div class="nf-nav">${links}</div><span class="nf-login">Login or Sign up</span></div>`;
  const siteButtons = `<div class="nf-actions">${kit.button({ icon: "Home", label: "Back to home", tone: "primary" })}${kit.button({ icon: "Mail", label: "Contact us" })}</div>`;
  const docsRows = DOCS_LINKS.map(
    ([name, text]) =>
      `<div>${kit.icon(name)}<b>${text}</b>${kit.icon("ChevronRight", { size: 18 })}</div>`,
  ).join("");
  const docsLinks = `<div class="nf-links">${docsRows}</div>`;
  const page = (size, text, more) =>
    `<div class="nf-page">${chatArt(size)}<h4>${HEADING}</h4><p>${text}</p>${more}</div>`;
  const site = (size) => page(size, SITE_TEXT, siteButtons);
  const docs = (size) => page(size, DOCS_TEXT, `${kit.search("Search the docs…")}${docsLinks}`);
  const sidebarRows = SIDEBAR.map((text) => `<span>${text}</span>`).join("");
  const sidebar = `<div class="nf-sidebar">${kit.search("Search")}${sidebarRows}</div>`;
  return [
    kit.section(
      "Left on read",
      "We said hi, the page read it, and the answer never came. The motion plays once, when the page opens.",
      kit.row(
        kit.phone(
          {
            height: PHONE_HEIGHT,
            note: "Two round buttons, one below the other.",
            title: "Website",
          },
          phoneHeader,
          site(300),
        ),
        kit.phone(
          {
            height: PHONE_HEIGHT,
            note: "Search and three links.",
            theme: "dark",
            title: "Docs, dark theme",
          },
          phoneHeader,
          docs(250),
        ),
      ),
      kit.desktop({ title: "Website on desktop" }, wideHeader, site(380)),
      kit.desktop(
        { note: "The sidebar stays.", title: "Docs on desktop" },
        wideHeader,
        `<div class="nf-docs">${sidebar}${docs(300)}</div>`,
      ),
    ),
  ];
}

export const styles = `
.wf-row + .wf-figure { margin-block-start: 22px; }
.nf-header { display: flex; align-items: center; justify-content: space-between; padding: 14px 22px; margin: 18px 16px 0; border: 1px solid var(--wf-border); border-radius: 40px; box-shadow: 0 6px 18px rgb(0 0 0 / 6%); }
.nf-brand { display: flex; gap: 10px; align-items: center; font-weight: 600; }
.nf-brand .wf-bondery { inline-size: 32px; block-size: 32px; }
.nf-nav { display: flex; gap: 28px; font-size: 15px; }
.nf-login { padding: 9px 18px; font-size: 14px; font-weight: 600; color: white; background: var(--wf-primary); border-radius: 30px; }
.nf-page { display: flex; flex: 1; flex-direction: column; gap: 14px; align-items: center; justify-content: center; padding: 28px 24px 36px; text-align: center; }
.nf-page h4 { margin-block-start: 14px; }
.wf-phone .nf-page h4 { font-size: 26px; }
.nf-page > p { max-inline-size: 34ch; }
.nf-actions { display: grid; gap: 10px; margin-block-start: 8px; }
.nf-actions .wf-button { justify-content: center; min-block-size: 44px; padding-inline: 26px; gap: 10px; border-radius: 32px; }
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
