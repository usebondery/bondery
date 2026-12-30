import { readFileSync } from "node:fs";

const ASSETS_DIR = new URL("../../../packages/branding/src/assets/", import.meta.url);
const STAR = `<svg class="cn-star" viewBox="14 10.6 33 33" aria-hidden="true"><path d="M28 16.500c.8-2.600 4.400-2.600 5.200 0 1.300 4.300 3.700 6.700 8 8 2.600.8 2.600 4.400 0 5.200-4.300 1.300-6.700 3.700-8 8-.8 2.600-4.400 2.600-5.200 0-1.300-4.300-3.700-6.700-8-8-2.600-.8-2.600-4.400 0-5.200 4.300-1.300 6.700-3.700 8-8z"/></svg>`;
const CHECK = `<svg class="cn-check" viewBox="0 0 24 24" aria-hidden="true"><path pathLength="1" d="M6.500 12.500l3.700 3.700 7.300-7.800"/></svg>`;
const CROSS = `<svg class="cn-cross" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 8l8 8M16 8l-8 8"/></svg>`;

function image(file, className) {
  const svg = readFileSync(new URL(file, ASSETS_DIR)).toString("base64");
  return `<img class="${className}" alt="" src="data:image/svg+xml;base64,${svg}">`;
}

/** The logo of a known app, or the star. `app` is a file name in `assets/brands`. */
function appMark(app) {
  if (!app) {
    return STAR;
  }
  return image(`brands/${app}.svg`, "cn-logo");
}

/** The real logo, unchanged. */
const BONDERY = image("icon.svg", "cn-bondery");

/** The end of the animation: green with a check, or red with a cross. */
function result(state) {
  return state === "failed"
    ? `<span class="cn-result" data-failed>${CROSS}</span>`
    : `<span class="cn-result">${CHECK}</span>`;
}

function mark(variant, { app, size, state = "live" }, inner) {
  const scale = size ? ` style="--cn-scale:${size}"` : "";
  return `<div class="cn cn-${variant}" data-state="${state}"${scale}>${inner(appMark(app), result(state))}</div>`;
}

/** A: two tiles with a line between them. The middle of the line gives the answer. */
function line(kit, options) {
  return mark(
    "line",
    options,
    (logo, end) =>
      `<span class="cn-tile">${logo}</span><span class="cn-track"><i class="cn-flow"></i><i class="cn-solid"></i><span class="cn-node">${kit.icon("ArrowsLeftRight", { size: 18, stroke: 2.2 })}${end}</span></span><span class="cn-tile">${BONDERY}</span>`,
  );
}

/** B: two tiles that overlap, and become one green tile. */
function merge(_kit, options) {
  return mark(
    "merge",
    options,
    (logo, end) =>
      `<i class="cn-ripple"></i><span class="cn-tile" data-side="start">${logo}</span><span class="cn-tile" data-side="end">${BONDERY}</span>${end}`,
  );
}

/** C: the app alone, with Bondery as a badge that turns into the check. */
function badge(_kit, options) {
  return mark(
    "badge",
    options,
    (logo, end) =>
      `<span class="cn-tile">${logo}</span><span class="cn-badge"><i class="cn-ring"></i><span class="cn-badge-front">${BONDERY}</span>${end}</span>`,
  );
}

export { badge, line, merge };
