/** Icons above the title of an email. The final files are PNG, because Gmail and Outlook drop SVG. */
import { readFileSync } from "node:fs";

const MAIL_OPEN = readFileSync(
  new URL("../../../packages/branding/src/assets/sign-in/mail-open.svg", import.meta.url),
  "utf8",
);
const HEART =
  "M0 11c-8-5-13-9.800-13-16A7.200 7.200 0 0 1 0-9 7.200 7.200 0 0 1 13-5C13 1.200 8 6 0 11z";
const STAR =
  "M48 23.500l5.300 10.700 11.800 1.700-8.500 8.300 2 11.800L48 50.400 37.400 56l2-11.800-8.500-8.300 11.800-1.700z";

/** One palette for the purple tile and one for a light background. */
const PALETTES = {
  plain: {
    ink: ["#7a2aa0", "#5c1c7b"],
    light: ["#c186dd", "#a34bcb"],
    line: "#5c1c7b",
    tint: ["#ead3f5", "#d8b1ea"],
  },
  tile: {
    ink: ["#a34bcb", "#7a2aa0"],
    light: ["#ffffff", "#faedff"],
    line: "#8931b2",
    tint: ["#edd9f7", "#d8b1ea"],
  },
};
const gradient = (id, [from, to]) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>`;
const defs = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${Object.entries(
  PALETTES,
)
  .flatMap(([palette, { ink, light, tint }]) => [
    gradient(`ei-${palette}-ink`, ink),
    gradient(`ei-${palette}-light`, light),
    gradient(`ei-${palette}-tint`, tint),
  ])
  .join(
    "",
  )}<mask id="ei-cut" maskUnits="userSpaceOnUse" x="0" y="0" width="96" height="96"><rect width="96" height="96" fill="#fff"/><circle cx="72" cy="68" r="22.500" fill="#000"/></mask></defs></svg>`;

/** Head and shoulders. `x` is the middle, `y` the top of the head, `r` the size of the head. */
function bust(x, y, r, look) {
  const width = r * 1.75;
  const top = y + r * 2.35;
  const bottom = top + r * 1.75;
  return `<g ${look}><circle cx="${x}" cy="${y + r}" r="${r}"/><path d="M${x - width} ${bottom - 3}C${x - width} ${top + r * 0.5} ${x - r} ${top} ${x} ${top}S${x + width} ${top + r * 0.5} ${x + width} ${bottom - 3}a3 3 0 0 1-3 3H${x - width + 3}a3 3 0 0 1-3-3z"/></g>`;
}

const DRAWINGS = {
  deleted: ({ ink, light, tint }) =>
    `<path d="M39 58L20 90M57 58l19 32" stroke-width="6" stroke-linecap="round" stroke="var(--ei-rail)"/><path d="M27 78h42" stroke-width="5.500" stroke-linecap="round" stroke="var(--ei-rail)"/><rect x="22" y="8" width="52" height="56" rx="16" ${light}/><rect x="30" y="17" width="36" height="22" rx="7.500" ${ink}/><circle cx="48" cy="26.500" r="4.700" ${light}/><path d="M39 39c0-4.300 3.800-7 9-7s9 2.700 9 7z" ${light}/><circle cx="33.500" cy="51" r="4.500" ${ink}/><circle cx="62.500" cy="51" r="4.500" ${ink}/><rect x="30" y="60" width="36" height="7" rx="3.500" ${tint}/>`,
  feedback: ({ ink, light }) =>
    `<path d="M27 10h42a18 18 0 0 1 18 18v24a18 18 0 0 1-18 18H46L31.500 83a3.500 3.500 0 0 1-5.800-2.700V70A18 18 0 0 1 9 52V28a18 18 0 0 1 18-18z" ${light}/><path d="${STAR}" ${ink} stroke-linejoin="round"/>`,
  reminder: ({ ink, light, tint }) =>
    `<circle cx="48" cy="78" r="9.500" ${tint}/><path d="M48 8c15.500 0 26 11 26 26v13c0 5 2 8.500 5.600 12.500 5 5.500 2 13.500-5.600 13.500H22c-7.600 0-10.600-8-5.600-13.500C20 55.500 22 52 22 47V34C22 19 32.500 8 48 8z" ${light}/><circle cx="71" cy="24" r="15" ${ink} stroke="var(--ei-edge)" stroke-width="4"/><path transform="translate(71 24.500) scale(.62)" d="${HEART}" fill="#fff"/>`,
  share: ({ ink, light, line, tint }) =>
    `<g mask="url(#ei-cut)"><rect x="6" y="14" width="80" height="60" rx="18" ${light}/><circle cx="31" cy="44" r="15" ${ink}/>${bust(31, 34, 4.8, 'fill="#fff"')}<rect x="54" y="32" width="22" height="8" rx="4" ${ink}/><rect x="54" y="47" width="15" height="8" rx="4" ${tint}/></g><circle cx="72" cy="68" r="18.500" ${light}/><path d="M64 68h15M73 61.500l6.500 6.500-6.500 6.500" stroke="${line === "#5c1c7b" ? "#fff" : line}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`,
  trial: ({ ink, light, tint }) =>
    `<path d="M24 14h48v11c0 10-6 15.500-13.500 20.500a3 3 0 0 0 0 5C66 55.500 72 61 72 71v11H24V71c0-10 6-15.500 13.500-20.500a3 3 0 0 0 0-5C30 40.500 24 35 24 25z" ${light}/><path d="M33 30h30c-2 5-6.500 8-11 11.500a6.500 6.500 0 0 0-2.500 4.500h-3a6.500 6.500 0 0 0-2.500-4.500C39.500 38 35 35 33 30z" ${ink}/><path d="M32 78c0-9 8-15 16-15s16 6 16 15z" ${ink}/><path d="M48 46v16" stroke-width="3.400" stroke="var(--ei-sand)"/><rect x="17" y="7" width="62" height="12" rx="6" ${tint}/><rect x="17" y="77" width="62" height="12" rx="6" ${tint}/>`,
  welcome: ({ light, tint }) =>
    `${bust(68, 34, 12.5, tint)}${bust(30, 34, 12.5, light)}<path transform="translate(49 17) scale(.95)" d="${HEART}" fill="var(--ei-heart)"/>`,
};

function drawing(name, palette) {
  if (name === "link") {
    return MAIL_OPEN.replace('width="96" height="96" ', "").replaceAll(
      "si-open-",
      `ei-link-${palette}-`,
    );
  }
  const { line } = PALETTES[palette];
  const fill = (part) => `fill="url(#ei-${palette}-${part})"`;
  const parts = { ink: fill("ink"), light: fill("light"), line, tint: fill("tint") };
  return `<svg viewBox="0 0 96 96" fill="none" aria-hidden="true">${DRAWINGS[name](parts)}</svg>`;
}

/** `look`: `tile` is the purple tile, `soft` a light circle, and `bare` has no background. */
function emailIcon(name, { look = "tile", size = 88 } = {}) {
  return `<span class="ei" data-look="${look}" style="inline-size:${size}px;block-size:${size}px">${drawing(name, look === "tile" ? "tile" : "plain")}</span>`;
}

const styles = `
.ei { display: grid; place-items: center; margin-inline: auto; --ei-edge: #fff; --ei-heart: #7a2aa0; --ei-rail: #d8b1ea; --ei-sand: #7a2aa0; }
.ei svg { inline-size: 64%; block-size: 64%; overflow: visible; }
.ei[data-look="tile"] { border-radius: 30%; --ei-edge: #b873d8; --ei-heart: #fff; --ei-rail: rgb(255 255 255 / 75%); background: linear-gradient(145deg, rgb(255 255 255 / 34%), rgb(255 255 255 / 4%)), linear-gradient(160deg, var(--wf-panel-from), var(--wf-panel-to)); box-shadow: inset 0 0 0 1px rgb(255 255 255 / 22%), inset 0 1.5px 0 rgb(255 255 255 / 40%); }
.ei[data-look="soft"] { border-radius: 50%; background: #f6ebfb; --ei-edge: #f6ebfb; }
.ei[data-look="soft"] svg { inline-size: 60%; block-size: 60%; }
.ei[data-look="bare"] svg { inline-size: 92%; block-size: 92%; }
`;

export { defs, emailIcon, styles };
