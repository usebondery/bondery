/**
 * Goodbye scenes for the page after an account is deleted: light, tint and ink on glass, like the
 * login drawings. The motion plays once, and a board repeats it.
 */
import { play, timeline } from "../login-motion/timeline.mjs";

const LOOP = 6400;
const START = 900;
const BACK = 6200;
const RESTS = 3000;
const LEAVE = "animation-timing-function: cubic-bezier(0.55, 0, 0.7, 0.6)";
const FAR = "animation-timing-function: cubic-bezier(0.4, 0, 0.3, 1)";
const LIGHT = 'fill="url(#gb-light)"';
const TINT = 'fill="url(#gb-tint)"';
const INK = 'fill="url(#gb-ink)"';

const stops = (from, to) =>
  `x1="0" y1="0" x2="0" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>`;
/** The gradients of the login drawings. They are on the page once. */
const defs = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><linearGradient id="gb-light" ${stops("#ffffff", "#faedff")}<linearGradient id="gb-tint" ${stops("#edd9f7", "#d8b1ea")}<linearGradient id="gb-ink" ${stops("#a34bcb", "#7a2aa0")}</defs></svg>`;

const HEART =
  "M0 6.500c-4.700-2.900-7.700-5.800-7.700-9.400A4.200 4.200 0 0 1 0-5.300 4.200 4.200 0 0 1 7.700-2.900C7.700.7 4.700 3.600 0 6.500z";

/** Windows of the carriage. The loved one waves from the second one. */
const WINDOWS = [92, 134, 176, 218]
  .map((x) => `<rect x="${x}" y="46" width="32" height="25" rx="8" ${INK}/>`)
  .join("");
const WHEELS = [104, 126, 214, 236]
  .map((x) => `<circle cx="${x}" cy="97" r="6.500" ${INK}/>`)
  .join("");

const SCENES = {
  avatar: {
    box: "0 0 124 124",
    drawing: `<circle class="gb-outline" cx="56" cy="64" r="36"/>
<g class="gb-lift"><circle cx="56" cy="64" r="38" ${LIGHT}/><circle cx="56" cy="53" r="12" ${INK}/><path d="M34 86c0-11 9.500-17 22-17s22 6 22 17a38 38 0 0 1-44 0z" ${INK}/>
<g class="gb-hand"><path d="M97 88L106 60" stroke="#fff" stroke-width="10.500" stroke-linecap="round"/></g></g>`,
  },
  horizon: {
    box: "0 0 124 124",
    drawing: `<circle cx="86" cy="42" r="17" ${TINT} opacity=".55"/><path d="M0 60c18-13 34-15 50-8 22-11 48-9 74 4v68H0z" fill="#fff" opacity=".2"/>
<path d="M83.500 56L46 128M88.500 56L126 128" stroke="#fff" stroke-width="4.500" stroke-linecap="round"/><path d="M79 69h14M73 82h26M65 99h42M55 118h62" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".6"/>
<g class="gb-far"><g transform="translate(13.500 8) scale(.9)"><rect x="54" y="34" width="52" height="56" rx="15" ${LIGHT}/><rect x="62" y="43" width="36" height="21" rx="7" ${INK}/><circle cx="80" cy="52" r="4.500" ${LIGHT}/><path d="M71.500 64c0-4 3.600-6.500 8.500-6.500s8.500 2.500 8.500 6.500z" ${LIGHT}/><circle cx="65" cy="76" r="4" ${INK}/><circle cx="95" cy="76" r="4" ${INK}/><rect x="60" y="88" width="40" height="6" rx="3" ${TINT}/></g></g>
<g class="gb-arm gb-arm-near"><path d="M37 98L50 71" stroke="#edd9f7" stroke-width="10" stroke-linecap="round"/></g>
<circle cx="25" cy="77" r="11.500" ${LIGHT}/><path d="M4 130v-18c0-12 8.500-18.500 21-18.500S46 100 46 112v18z" ${LIGHT}/>`,
  },
  platform: {
    box: "0 0 236 124",
    drawing: `<rect y="103" width="236" height="4" ${TINT} opacity=".7"/>
<g class="gb-train"><rect x="78" y="32" width="186" height="64" rx="16" ${LIGHT}/><path d="M78 48a16 16 0 0 1 16-16h170v7H81z" ${TINT}/><rect x="78" y="78" width="186" height="6" ${TINT}/>${WINDOWS}<circle cx="150" cy="56" r="5" ${LIGHT}/><path d="M140.500 71c0-5 4-8 9.500-8s9.500 3 9.500 8z" ${LIGHT}/><g class="gb-friend"><path d="M158 67l4-9" stroke="#fff" stroke-width="3.600" stroke-linecap="round"/></g>${WHEELS}</g>
<rect y="106" width="236" height="20" fill="#fff" opacity=".92"/>
<path class="gb-heart" transform="translate(84 40)" d="${HEART}" fill="#fff"/>
<g class="gb-arm gb-arm-side"><path d="M51 73L64 52" stroke="#edd9f7" stroke-width="7.500" stroke-linecap="round"/></g>
<circle cx="42" cy="54" r="9.500" ${LIGHT}/><path d="M30 78a12 12 0 0 1 24 0v28H30z" ${LIGHT}/><rect x="12" y="88" width="15" height="18" rx="4" ${TINT}/><path d="M16.500 88v-3.500h6V88" stroke="#d8b1ea" stroke-width="2.200"/>`,
  },
};

/** `at` stops it, in milliseconds after the motion started. `height` is the glass tile. */
function scene(name, { at, height = 124 } = {}) {
  const { box, drawing } = SCENES[name];
  const [, , width, tall] = box.split(" ").map(Number);
  const still = at === undefined ? "" : `;--at:${-(START + at)}ms;--play:paused`;
  return `<span class="wf-glass gb-tile" style="inline-size:${(height * width) / tall}px;block-size:${height}px;border-radius:${height * 0.3}px${still}"><svg class="gb" viewBox="${box}" fill="none" aria-hidden="true">${drawing}</svg></span>`;
}

const move = timeline({ back: BACK, isReset: true, loop: LOOP, start: START });
/** Waves until `until`, then lowers a little and stays. */
function wave(name, until, [low, high], rest) {
  const steps = [];
  for (let ms = 0; ms < until; ms += 520) {
    steps.push([ms, `transform: rotate(${low}deg)`], [ms + 260, `transform: rotate(${high}deg)`]);
  }
  return move(name, [...steps, [until, `transform: rotate(${rest}deg)`]]);
}

const keyframes = [
  move("gb-train", [
    [0, `transform: none; ${LEAVE}`],
    [2300, "transform: translateX(176px)"],
  ]),
  move("gb-heart", [
    [1500, "opacity: 0; translate: 0 8px"],
    [1900, "opacity: 1; translate: 0 0"],
    [2700, "opacity: 1; translate: 0 -7px"],
  ]),
  move("gb-far", [
    [0, `transform: none; ${FAR}`],
    [2500, "transform: translateY(-1px) scale(0.24)"],
  ]),
  move("gb-lift", [
    [1500, `transform: none; opacity: 1; ${LEAVE}`],
    [2300, "transform: translateY(-46px) scale(0.72); opacity: 0"],
  ]),
  move("gb-outline", [
    [1700, "opacity: 0"],
    [2400, "opacity: 1"],
  ]),
  wave("gb-arm", 2600, [-22, 10], -4),
  wave("gb-friend", 2600, [-24, 20], 0),
  wave("gb-hand", 1560, [-14, 14], 0),
].join("\n");

const styles = `
.gb-tile { overflow: hidden; }
.gb-tile .gb { inline-size: 100%; block-size: 100%; }
.gb-outline { fill: none; stroke: white; stroke-width: 3.6; stroke-linecap: round; stroke-dasharray: 0.1 7.54; }
.gb-arm-near { transform-origin: 37px 98px; }
.gb-arm-side { transform-origin: 51px 73px; }
.gb-friend { transform-origin: 158px 67px; }
.gb-hand { transform-origin: 97px 88px; }
.gb-lift { transform-origin: 62px 64px; }
.gb-far { transform-origin: 86px 56px; }
${play(
  LOOP,
  Object.fromEntries(
    ["train", "heart", "far", "lift", "outline", "arm", "friend", "hand"].map((name) => [
      `.gb-${name}`,
      `gb-${name}`,
    ]),
  ),
)}
${keyframes}
@media (prefers-reduced-motion: reduce) { .gb { --at: -${START + RESTS}ms; --play: paused; } }
`;

export { defs, scene, styles };
