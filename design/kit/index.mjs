import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";

// React and the icons are dependencies of the webapp, not of the repo root.
const requireFromWebapp = createRequire(new URL("../../apps/webapp/package.json", import.meta.url));
const { createElement } = requireFromWebapp("react");
const { renderToStaticMarkup } = requireFromWebapp("react-dom/server");
const tablerIcons = requireFromWebapp("@tabler/icons-react");

const LOGOTYPE_RATIO = 866 / 256;
const SVG_SIZE = /<svg(?<rest>[^>]*?)\swidth="[^"]*"\sheight="[^"]*"/u;
const ASSETS_DIR = new URL("../../packages/branding/src/assets/", import.meta.url);
/** The height of `connectArt` that needs no zoom. */
const CONNECT_SIZE = 124;
const DRAWINGS_DIR = new URL("../../packages/branding/src/assets/sign-in/", import.meta.url);
/** How much of the glass tile a drawing fills. */
const DRAWING_SCALE = 0.66;
const KEYBOARD_ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];

/** Writes HTML attributes. `true` writes the bare name, and `undefined` and `false` write nothing. */
function attributes(values) {
  return Object.entries(values)
    .filter(([, value]) => value !== undefined && value !== false)
    .map(([name, value]) => (value === true ? ` ${name}` : ` ${name}="${value}"`))
    .join("");
}

/** Joins parts. A flow can pass `false` or `undefined` for a part that is not there. */
function join(parts) {
  return parts
    .flat()
    .filter((part) => typeof part === "string")
    .join("");
}

/** A Tabler icon by its name without `Icon`, such as `Mail` or `MailFilled`. */
function icon(name, { size = 20, stroke = 1.6 } = {}) {
  const component = tablerIcons[`Icon${name}`];
  if (!component) {
    throw new Error(`Tabler has no icon "${name}". Search on https://tabler.io/icons.`);
  }
  return renderToStaticMarkup(createElement(component, { "aria-hidden": true, size, stroke }));
}

/** An SVG file of `packages/branding/src/assets`, unchanged. */
function assetImage(file, className) {
  const svg = readFileSync(new URL(file, ASSETS_DIR)).toString("base64");
  return `<img class="${className}" alt="" src="data:image/svg+xml;base64,${svg}">`;
}

/**
 * The app and Bondery with a line between them: `ConnectArt` in the webapp. `app` is a file name
 * in `assets/brands`. Without one there is a star. `state`: `idle`, `connected` or `failed`.
 */
function connectArt({ app, iconName = "SparkleFilled", size = 124, state = "idle" } = {}) {
  const mark = app
    ? assetImage(`brands/${app}.svg`, "wf-connect-logo")
    : icon(iconName, { size: 40 });
  const middle = { connected: "Check", failed: "X", idle: "ArrowsLeftRight" }[state];
  const node = `<span class="wf-connect-node">${icon(middle, { size: 20, stroke: 2.6 })}</span>`;
  return `<div class="wf-connect" data-state="${state}" style="zoom:${size / CONNECT_SIZE}"><span class="wf-connect-tile">${mark}</span><i></i>${node}<i></i><span class="wf-connect-tile"><span class="wf-connect-logo wf-bondery"></span></span></div>`;
}

/** A drawing of `packages/branding/src/assets/sign-in` on a glass tile. `size` is the tile. */
function glassArt(name, size) {
  const names = readdirSync(DRAWINGS_DIR).map((file) => file.replace(".svg", ""));
  if (!names.includes(name)) {
    throw new Error(`No drawing "${name}". There are: ${names.join(", ")}.`);
  }
  const drawing = readFileSync(new URL(`${name}.svg`, DRAWINGS_DIR), "utf8");
  const inner = Math.round(size * DRAWING_SCALE);
  const svg = drawing.replace(
    SVG_SIZE,
    `<svg$<rest> width="${inner}" height="${inner}" aria-hidden="true"`,
  );
  return `<span class="wf-glass" style="inline-size:${size}px;block-size:${size}px">${svg}</span>`;
}

/** The page holds the file once, because it is on every sign-in screen. */
function logo(height = 34) {
  return `<span class="wf-logo" style="inline-size:${Math.round(height * LOGOTYPE_RATIO)}px;block-size:${height}px"></span>`;
}

/** Puts each item in an element of its own. */
function wrapEach(tag, items) {
  return items.map((item) => `<${tag}>${item}</${tag}>`).join("");
}

/* ── The board ─────────────────────────────────────────────────────────── */

function section(title, lead, ...parts) {
  const text = lead ? `<p class="wf-lead wf-muted">${lead}</p>` : "";
  return `<section class="wf-section"><h2>${title}</h2>${text}${join(parts)}</section>`;
}

function row(...parts) {
  return `<div class="wf-row">${join(parts)}</div>`;
}

function bullets(...items) {
  return `<ul class="wf-bullets">${wrapEach("li", items)}</ul>`;
}

/** A name for a part of a comparison, with an optional remark beside it. */
function label(title, note) {
  const remark = note ? `<small class="wf-muted">${note}</small>` : "";
  return `<div class="wf-label">${title}${remark}</div>`;
}

/** Small things side by side on the brand color, such as icons. */
function strip(...items) {
  return `<div class="wf-strip">${wrapEach("div", items)}</div>`;
}

function figure({ isWide, note = "", title }, screen) {
  const caption = title
    ? `<figcaption>${title}<small class="wf-muted">${note}</small></figcaption>`
    : "";
  return `<figure class="wf-figure"${attributes({ "data-wide": isWide })}>${caption}${screen}</figure>`;
}

/**
 * A phone screen.
 *
 * `width` is 390 by default. Use 320 for the smallest phone. `isFit` drops the phone height, for a
 * detail such as a group of buttons. `isScrollable` says that content below the edge is intended.
 */
function phone(
  { height, isFit, isScrollable, note, theme = "light", title, width = 390 },
  ...parts
) {
  const style = [
    width === 390 ? "" : `inline-size:${width}px;`,
    height ? `block-size:${height}px;` : "",
  ].join("");
  const screen = `<div class="wf-screen wf-phone"${attributes({
    "data-fit": isFit,
    "data-scrollable": isScrollable,
    "data-theme": theme,
    "data-title": title,
    style: style || undefined,
  })}>${join(parts)}</div>`;
  return figure({ note, title }, screen);
}

/** A desktop screen across the width of the board. */
function desktop({ note, theme = "light", title }, ...parts) {
  const screen = `<div class="wf-screen wf-desktop"${attributes({
    "data-theme": theme,
    "data-title": title,
  })}>${join(parts)}</div>`;
  return figure({ isWide: true, note, title }, screen);
}

/* ── Sign-in pages ─────────────────────────────────────────────────────── */

/**
 * The purple panel with the logo. `visual` is a drawing or an icon, centered. `text` is text
 * such as the slogan. `isCompact` is for a screen with little room, such as one with a keyboard.
 */
function brandPanel({ text = "", hasBack, isCompact, visual }) {
  const top = `<div class="wf-brand-top">${hasBack ? icon("ArrowLeft", { size: 30 }) : ""}${logo()}</div>`;
  const middle = visual ? `<div class="wf-brand-art">${visual}</div>` : text;
  return `<div class="wf-brand"${attributes({
    "data-art": visual ? true : undefined,
    "data-compact": isCompact,
  })}>${top}${middle}</div>`;
}

/**
 * The white part below the brand panel on a phone. It fills the screen unless `isFill` is false.
 * `isCentered` puts the content in the middle, for a loader.
 */
function sheet({ isCentered, isFill = true } = {}, ...parts) {
  return `<div class="wf-sheet"${attributes({ "data-center": isCentered, "data-fill": isFill })}>${join(parts)}</div>`;
}

/** The desktop sign-in card: the brand panel beside the form. */
function split(panel, ...form) {
  return `<div class="wf-split">${panel}<div class="wf-split-form">${join(form)}</div></div>`;
}

/* ── Parts of a screen ─────────────────────────────────────────────────── */

function heading(title, text) {
  const paragraph = text ? `<p>${text}</p>` : "";
  return `<div class="wf-heading"><h4>${title}</h4>${paragraph}</div>`;
}

/**
 * `tone`: `primary`, `linkedin`, `github`, `passkey`, `outline`, `danger` or `text`. Without one the
 * button is neutral. `isBadgeBelow` puts the badge on a second line, for a narrow screen.
 * `isLoading` shows the loader in the place of the icon.
 */
function button({
  badge,
  icon: iconName,
  iconColor,
  isBadgeBelow,
  isDisabled,
  isLoading,
  label: text,
  tone,
}) {
  const color = iconColor && !tone ? ` style="color:${iconColor}"` : "";
  const leading = iconName
    ? `<span class="wf-button-icon"${color}>${isLoading ? spinner(20) : icon(iconName)}</span>`
    : "";
  const trailing = badge ? `<span class="wf-button-badge">${badge}</span>` : "";
  return `<div class="wf-button"${attributes({
    "data-badge": badge && isBadgeBelow ? "below" : undefined,
    "data-disabled": isDisabled,
    "data-plain": !iconName,
    "data-tone": tone,
  })}>${leading}<span class="wf-button-label">${text}</span>${trailing}</div>`;
}

/**
 * Buttons below each other. Icons share one line and labels share one line.
 * `start` is for a list that people scan. `center` keeps the group in the middle, for a decision.
 * `isFooter` makes them pills at the bottom of a phone screen.
 */
function buttonStack({ align = "start", isFooter } = {}, ...buttons) {
  return `<div class="wf-stack" data-align="${align}"${attributes({ "data-footer": isFooter })}>${buttons.map(button).join("")}</div>`;
}

function field({ isFocused, label: text, value }) {
  const caption = text ? `<span>${text}</span>` : "";
  return `<div class="wf-field">${caption}<div class="wf-input"${attributes({
    "data-focus": isFocused,
  })}>${value}</div></div>`;
}

function search(text) {
  return `<div class="wf-input wf-search">${icon("Search")}${text}</div>`;
}

/** The account that a step is about. */
function accountCard({ email, initials, name }) {
  return `<div class="wf-account"><span class="wf-account-photo">${initials}</span><div><b>${name}</b><p>${email}</p></div></div>`;
}

/** One choice of a radio group, with its explanation in view. */
function option({ isDisabled, isSelected, text, title }) {
  return `<div class="wf-option"${attributes({
    "data-disabled": isDisabled,
    "data-selected": isSelected,
  })}><span class="wf-radio"></span><div><b>${title}</b><p>${text}</p></div></div>`;
}

function notice({ icon: iconName = "AlertTriangle", text }) {
  return `<div class="wf-notice">${icon(iconName, { size: 24 })}<span>${text}</span></div>`;
}

function checklist(...items) {
  const rows = items.map((item) => `<div>${icon("CircleCheck", { size: 24 })}${item}</div>`);
  return `<div class="wf-checklist">${rows.join("")}</div>`;
}

function finePrint(text) {
  return `<p class="wf-fine">${text}</p>`;
}

/** The loader: a full track, and an arc with round ends that turns in it. */
function spinner(size = 44) {
  return `<svg class="wf-spinner" viewBox="0 0 40 40" width="${size}" height="${size}" aria-hidden="true"><circle cx="20" cy="20" r="17.5"/><circle cx="20" cy="20" r="17.5" pathLength="100"/></svg>`;
}

/** The error notification of the app: `errorNotificationTemplate` in the Mantine host. */
function toast(title, text) {
  const mark = `<span class="wf-toast-icon">${icon("X", { size: 18 })}</span>`;
  return `<div class="wf-toast">${mark}<div><b>${title}</b><p>${text}</p></div>${icon("X", { size: 16 })}</div>`;
}

/** The keyboard of the phone. The check fails when it covers the form. */
function keyboard() {
  const wideKey = (text, width) => `<span style="inline-size:${width}px">${text}</span>`;
  const letterRows = KEYBOARD_ROWS.map((letters) => wrapEach("span", Array.from(letters)));
  const lastRow = [wideKey("123", 62), wideKey("space", 184), wideKey("go", 76)].join("");
  return `<div class="wf-keyboard">${wrapEach("div", [...letterRows, lastRow])}</div>`;
}

/** A real render of the app, such as a map. `path` is a file in `design/flows/`. */
function image(path, alt) {
  return `<img class="wf-image" src="wf-image:${path}" alt="${alt}">`;
}

/** A scene of `scenes` in the flow file: our real components, from `design/kit/capture.mjs`. */
function capture(flow, scene, alt) {
  return image(`../../.temp/wireframes/captures/${flow}/${scene}.png`, alt);
}

function topBar({ hasBack, title }) {
  const back = hasBack ? `<span class="wf-square">${icon("ArrowLeft", { size: 26 })}</span>` : "";
  return `<div class="wf-topbar">${back}${title}<span class="wf-square">${icon("Menu2", { size: 26 })}</span></div>`;
}

/** The area below the top bar. `isCentered` is for an empty state. */
function content({ isCentered } = {}, ...parts) {
  return `<div class="wf-content"${attributes({ "data-center": isCentered })}>${join(parts)}</div>`;
}

function card(...parts) {
  return `<div class="wf-card">${join(parts)}</div>`;
}

/** An icon on a tinted tile. `color` tints it, and without one it is purple. */
function tile(iconName, color) {
  return `<span class="wf-tile"${attributes({
    style: color ? `--wf-tile:${color}` : undefined,
  })}>${icon(iconName, { size: 24 })}</span>`;
}

function listRow({ leading = "", text, title, trailing = "" }) {
  return `<div class="wf-list-row">${leading}<div class="wf-list-text"><b>${title}</b><p>${text}</p></div>${trailing}<span class="wf-dim">${icon("ChevronRight")}</span></div>`;
}

/** Up to three people, then how many more. Pass initials, never the name of a real contact. */
function avatars(initials, moreCount = 0) {
  const people = initials.map((text) => `<span>${text}</span>`).join("");
  const more = moreCount > 0 ? `<span data-more>+${moreCount}</span>` : "";
  return `<div class="wf-avatars">${people}${more}</div>`;
}

function searchButton() {
  return `<span class="wf-search-button">${icon("Search", { size: 26 })}</span>`;
}

/** A sheet over a dimmed page. */
function modal({ icon: iconName, title }, ...parts) {
  const head = `<div class="wf-modal-title">${icon(iconName, { size: 26 })}${title}${icon("X", { size: 26 })}</div>`;
  return `<div class="wf-shade"></div><div class="wf-modal">${head}${join(parts)}</div>`;
}

export const kit = {
  accountCard,
  avatars,
  brandPanel,
  bullets,
  button,
  buttonStack,
  capture,
  card,
  checklist,
  connectArt,
  content,
  desktop,
  field,
  finePrint,
  glassArt,
  heading,
  icon,
  image,
  keyboard,
  label,
  listRow,
  logo,
  modal,
  notice,
  option,
  phone,
  row,
  search,
  searchButton,
  section,
  sheet,
  spinner,
  split,
  strip,
  tile,
  toast,
  topBar,
};
