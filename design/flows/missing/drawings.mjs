/**
 * Drawings for pages without content, in the style of the login drawings: light, tint and ink on
 * glass. White dots always mark what is gone. The motion plays once, and a board repeats it.
 */
import { play, timeline } from "../login-motion/timeline.mjs";

const LOOP = 5200;
const START = 1100;
const BACK = 5000;
const RESTS = 1500;
const FALL = "animation-timing-function: cubic-bezier(0.5, 0, 0.9, 0.5)";
const RISE = "animation-timing-function: cubic-bezier(0.1, 0.5, 0.5, 1)";
const LIGHT = 'fill="url(#mi-light)"';
const TINT = 'fill="url(#mi-tint)"';
const INK = 'fill="url(#mi-ink)"';

const stops = (from, to) =>
  `x1="0" y1="0" x2="0" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>`;
/** The gradients of the login drawings. They are on the page once. */
const defs = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><linearGradient id="mi-light" ${stops("#ffffff", "#faedff")}<linearGradient id="mi-tint" ${stops("#edd9f7", "#d8b1ea")}<linearGradient id="mi-ink" ${stops("#a34bcb", "#7a2aa0")}<mask id="mi-cloud-cut" maskUnits="userSpaceOnUse" x="0" y="0" width="96" height="96"><rect width="96" height="96" fill="#fff"/><circle cx="70" cy="68" r="23.500" fill="#000"/></mask></defs></svg>`;

/** Head and shoulders. `x` is the middle, `y` the top of the head, `r` the size of the head. */
function bust(x, y, r, look) {
  const width = r * 1.75;
  const top = y + r * 2.35;
  const bottom = top + r * 1.75;
  return `<g ${look}><circle cx="${x}" cy="${y + r}" r="${r}"/><path d="M${x - width} ${bottom - 3}C${x - width} ${top + r * 0.5} ${x - r} ${top} ${x} ${top}S${x + width} ${top + r * 0.5} ${x + width} ${bottom - 3}a3 3 0 0 1-3 3H${x - width + 3}a3 3 0 0 1-3-3z"/></g>`;
}

const LARGE_TEETH = [0, 45, 90, 135]
  .map(
    (turn) =>
      `<rect x="31" y="8" width="14" height="64" rx="5" transform="rotate(${turn} 38 40)"/>`,
  )
  .join("");
const SMALL_TEETH = [0, 60, 120]
  .map(
    (turn) =>
      `<rect x="68.500" y="48" width="9" height="36" rx="3.500" transform="rotate(${turn} 73 66)"/>`,
  )
  .join("");

const DRAWINGS = {
  chat: `<path d="M27 13h42a18 18 0 0 1 18 18v20a18 18 0 0 1-18 18H46L31.500 81a3.500 3.500 0 0 1-5.800-2.700V69A18 18 0 0 1 9 51V31a18 18 0 0 1 18-18z" ${LIGHT}/>
<circle class="mi-ink-dots mi-gap" cx="67" cy="41" r="6"/><circle class="mi-type-a" cx="29" cy="41" r="6.500" ${INK}/><circle class="mi-type-b" cx="48" cy="41" r="6.500" ${INK}/>
<circle class="mi-dot" cx="67" cy="41" r="8" ${INK} stroke="#fff" stroke-width="3"/>`,
  failed: `<g mask="url(#mi-cloud-cut)"><circle cx="54" cy="37" r="24" ${TINT}/><path d="M28 34a21 21 0 0 1 20 14.500c2-1 4.500-1.500 7-1.500h15a14.500 14.500 0 0 1 0 29H28a21 21 0 0 1 0-42z" ${LIGHT}/></g>
<circle cx="70" cy="68" r="19" ${LIGHT}/><g class="mi-retry"><path d="M79 68a9 9 0 1 1-2.800-6.500" class="mi-stroke"/><path d="M78.500 55.500v7h-7" class="mi-stroke"/></g>`,
  group: `${bust(20, 25, 9.5, LIGHT)}${bust(76, 25, 9.5, LIGHT)}<g class="mi-gap">${bust(48, 29, 12, 'class="mi-dots"')}</g><g class="mi-leave">${bust(48, 29, 12, TINT)}</g>`,
  interaction: `<rect x="11" y="18" width="74" height="68" rx="18" ${LIGHT}/><path d="M11 40v-4a18 18 0 0 1 18-18h38a18 18 0 0 1 18 18v4z" ${TINT}/>
<circle class="mi-ink-dots mi-gap" cx="48" cy="62" r="12.500"/>
<g class="mi-sheet"><path d="M11 40h74v28a18 18 0 0 1-18 18H29a18 18 0 0 1-18-18z" ${LIGHT} stroke="#d8b1ea" stroke-width="1"/><path d="M48 73.500c-7-4.300-11.500-8.600-11.500-14a6.300 6.300 0 0 1 11.500-3.600 6.300 6.300 0 0 1 11.500 3.600c0 5.400-4.500 9.700-11.500 14z" ${INK}/></g>
<path d="M32 11v14M64 11v14" class="mi-stroke"/>`,
  page: `<g transform="rotate(-38 48 48)"><g class="mi-link-a"><rect x="4" y="34" width="44" height="28" rx="14" class="mi-ring"/><path d="M26 48h13" class="mi-stroke mi-pin"/></g><g class="mi-link-b"><rect x="48" y="34" width="44" height="28" rx="14" class="mi-ring" data-tint/><path d="M57 48h13" class="mi-stroke mi-pin"/></g><path class="mi-spark" d="M48 26v-11M40 28l-6-8M56 28l6-8"/></g>`,
  person: `<rect x="6" y="16" width="84" height="60" rx="18" ${LIGHT}/><rect x="56" y="33" width="23" height="8" rx="4" ${INK}/><rect x="56" y="49" width="16" height="8" rx="4" ${TINT}/>
<circle class="mi-ink-dots mi-gap" cx="33" cy="45" r="14.500"/>
<g class="mi-photo"><circle cx="33" cy="45" r="16.500" ${INK} stroke="#fff" stroke-width="3"/>${bust(33, 34.5, 5, LIGHT)}</g>`,
  settings: `<g class="mi-gear-a" ${LIGHT}>${LARGE_TEETH}<circle cx="38" cy="40" r="25"/><circle cx="38" cy="40" r="10.500" ${INK}/></g>
<circle class="mi-dots mi-gap-late" cx="73" cy="66" r="14"/><g class="mi-slip"><g class="mi-gear-b" ${TINT}>${SMALL_TEETH}<circle cx="73" cy="66" r="13"/><circle cx="73" cy="66" r="5.500" ${INK}/></g></g>`,
};

/** `at` stops it, in milliseconds after the motion started. `size` is the glass tile. */
function missingArt(name, { at, size = 124 } = {}) {
  const still = at === undefined ? "" : `;--at:${-(START + at)}ms;--play:paused`;
  return `<span class="mi-tile" style="inline-size:${size}px;block-size:${size}px${still}"><svg class="mi" viewBox="0 0 96 96" fill="none" aria-hidden="true">${DRAWINGS[name]}</svg></span>`;
}

const move = timeline({ back: BACK, isReset: true, loop: LOOP, start: START });
/** A part drops out of its place, bounces once and lies still. */
function drop(name, [x, y], turn) {
  return move(name, [
    [0, `transform: none; ${RISE}`],
    [180, `transform: translate(${x * 0.2}px, -9px) rotate(${turn * 0.2}deg); ${FALL}`],
    [560, `transform: translate(${x * 0.65}px, ${y}px) rotate(${turn * 0.65}deg); ${RISE}`],
    [740, `transform: translate(${x * 0.85}px, ${y - 9}px) rotate(${turn * 0.85}deg); ${FALL}`],
    [940, `transform: translate(${x}px, ${y}px) rotate(${turn}deg)`],
  ]);
}

const keyframes = [
  drop("mi-photo", [36, 26], 24),
  drop("mi-dot", [10, 41], 0),
  move("mi-type-a", [
    [0, "transform: none"],
    [900, "transform: none"],
    [1040, "transform: translateY(-5px)"],
    [1200, "transform: none"],
  ]),
  move("mi-type-b", [
    [0, "transform: none"],
    [1000, "transform: none"],
    [1140, "transform: translateY(-5px)"],
    [1300, "transform: none"],
  ]),
  move("mi-leave", [
    [0, `transform: none; opacity: 1; ${RISE}`],
    [160, `transform: translateY(3px); opacity: 1; ${FALL}`],
    [620, "transform: translateY(-34px) scale(0.86); opacity: 0"],
  ]),
  move("mi-gap", [
    [0, "opacity: 0"],
    [120, "opacity: 0"],
    [420, "opacity: 1"],
  ]),
  move("mi-gap-late", [
    [0, "opacity: 0"],
    [760, "opacity: 0"],
    [1050, "opacity: 1"],
  ]),
  move("mi-sheet", [
    [0, `transform: none; opacity: 1; ${FALL}`],
    [300, "transform: rotate(-9deg) translateY(2px); opacity: 1"],
    [950, "transform: rotate(-48deg) translate(-26px, 46px); opacity: 0"],
  ]),
  move("mi-link-a", [
    [0, `transform: translateX(11px); ${RISE}`],
    [220, `transform: translateX(14px); ${FALL}`],
    [420, "transform: translateX(-5px)"],
    [640, "transform: translateX(-1px)"],
  ]),
  move("mi-link-b", [
    [0, `transform: translateX(-11px); ${RISE}`],
    [220, `transform: translateX(-14px); ${FALL}`],
    [420, "transform: translateX(5px)"],
    [640, "transform: translateX(1px)"],
  ]),
  move("mi-spark", [
    [0, "opacity: 0; transform: scale(0.4)"],
    [330, `opacity: 0; transform: scale(0.4); ${RISE}`],
    [560, "opacity: 1; transform: scale(1)"],
  ]),
  move("mi-gear-a", [
    [0, `transform: none; ${FALL}`],
    [700, "transform: rotate(135deg)"],
    [820, "transform: rotate(127deg)"],
    [960, "transform: rotate(135deg)"],
  ]),
  move("mi-gear-b", [
    [0, `transform: rotate(0deg); ${FALL}`],
    [700, "transform: rotate(-180deg)"],
    [1300, "transform: rotate(-156deg)"],
  ]),
  move("mi-slip", [
    [0, "transform: none"],
    [700, `transform: none; ${FALL}`],
    [1050, `transform: translate(9px, 17px); ${RISE}`],
    [1180, `transform: translate(10px, 13px); ${FALL}`],
    [1320, "transform: translate(11px, 17px)"],
  ]),
  move("mi-retry", [
    [0, "transform: rotate(0deg)"],
    [650, "transform: rotate(360deg)"],
    [800, "transform: rotate(360deg)"],
    [1450, "transform: rotate(720deg)"],
  ]),
].join("\n");

const styles = `
.mi-tile { position: relative; display: grid; place-items: center; color: white; border-radius: 30%;
  background: linear-gradient(145deg, rgb(255 255 255 / 34%), rgb(255 255 255 / 4%)), linear-gradient(160deg, var(--wf-panel-from), var(--wf-panel-to));
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 22%), inset 0 1.5px 0 rgb(255 255 255 / 40%), 0 1px 3px rgb(0 0 0 / 12%), 0 6px 12px -6px rgb(0 0 0 / 16%); }
.mi { inline-size: 66%; block-size: 66%; overflow: visible; }
.mi-stroke { stroke: rgb(137 49 178); stroke-width: 5; stroke-linecap: round; stroke-linejoin: round; }
.mi-pin { opacity: 0; }
.mi-ring { stroke: white; stroke-width: 11; }
.mi-ring[data-tint] { stroke: rgb(224 194 238); }
.mi-spark { stroke: white; stroke-width: 4.5; stroke-linecap: round; transform-origin: 48px 34px; }
.mi-dots, .mi-ink-dots { fill: none; stroke: white; stroke-width: 3.4; stroke-linecap: round; stroke-dasharray: 0.1 6.4; }
.mi-ink-dots { stroke: rgb(163 75 203); stroke-width: 3; stroke-dasharray: 0.1 5.6; }
.mi-photo { transform-origin: 33px 45px; }
.mi-leave { transform-origin: 48px 45px; }
.mi-sheet { transform-origin: 14px 42px; }
.mi-gear-a { transform-origin: 38px 40px; }
.mi-gear-b { transform-origin: 73px 66px; }
.mi-retry { transform-origin: 70px 68px; }
${play(
  LOOP,
  Object.fromEntries(
    [
      "photo",
      "dot",
      "type-a",
      "type-b",
      "leave",
      "gap",
      "gap-late",
      "sheet",
      "link-a",
      "link-b",
      "spark",
      "gear-a",
      "gear-b",
      "slip",
      "retry",
    ].map((name) => [`.mi-${name}`, `mi-${name}`]),
  ),
)}
${keyframes}
@media (prefers-reduced-motion: reduce) { .mi { --at: -${START + RESTS}ms; --play: paused; } }
`;

export { defs, missingArt, styles };
